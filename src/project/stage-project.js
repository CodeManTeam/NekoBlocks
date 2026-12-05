'use strict';
const { randomUUID } = require('node:crypto');
const { deflateSync } = require('node:zlib');
const { compileJavaScriptProject } = require('../compiler/javascript-project');
const { applyProperties } = require('./project-properties');
const { applyAssetOperations } = require('./project-assets');

// This placeholder has no external dependency; player data-URL support is unverified.
function pngChunk(type, data) {
  const name = Buffer.from(type), length = Buffer.alloc(4), checksum = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  let crc = 0xffffffff;
  for (const byte of Buffer.concat([name, data])) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  checksum.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  return Buffer.concat([length, name, data, checksum]);
}
const header = Buffer.alloc(13);
header.writeUInt32BE(1, 0); header.writeUInt32BE(1, 4); header[8] = 8; header[9] = 6;
const PLACEHOLDER = 'data:image/png;base64,' + Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk('IHDR', header),
  pngChunk('IDAT', deflateSync(Buffer.from([0, 255, 255, 255, 255]))), pngChunk('IEND', Buffer.alloc(0))
]).toString('base64');
const workspace = () => ({ blocks: {}, connections: {}, comments: {} });
const validName = (value, label) => {
  if (typeof value !== 'string' || !value.trim() || value.length > 200) throw new Error(`${label} must be a nonempty string of at most 200 characters`);
  return value;
};

function createStageProject(config, readSource, readImage) {
  if (!config || config.version !== 1 || !Array.isArray(config.scenes) || !config.scenes.length) throw new Error('work.json requires version 1 and at least one scene');
  const checkKeys = (item, allowed, label) => {
    if (Array.isArray(item) || Object.keys(item).some(key => !allowed.includes(key))) throw new Error(`Unsupported ${label} property`);
  };
  checkKeys(config, ['version', 'name', 'size', 'variables', 'scenes'], 'project');
  if (typeof readSource !== 'function') throw new Error('A source reader is required');
  const project = {
    hidden_toolbox: { toolbox: [], blocks: [] }, work_source_label: 1, sample_id: '', version: 25,
    application_version: '4.11.20', work_type: 'KITTEN', type: 1,
    project_name: validName(config.name === undefined ? 'New Project' : config.name, 'Project name'),
    size: { width: 960, height: 720 }, variables: {}, variable_order: [], cloud_variables: {},
    audio: {}, audio_order: [], midimusic: [], midi_order: [], matrix: {}, models: {},
    toolbox: {}, toolbox_order: [], last_toolbox_order: [], hardware_type: '', device_widget_type: null,
    is_partial: false, ai_lab: {}, broadcasts: {}, painter: { color: [] },
    theatre: { scenes_order: [], scenes: {}, actors: {}, videos: {}, styles: {}, groups: {}, timer: {} }
  };
  const entries = [], names = new Set(), dataPatches = [], entityPatches = [];
  const addVariables = (items, owner) => {
    if (items === undefined) return;
    if (!Array.isArray(items)) throw new Error('variables must be an array');
    const names = new Set();
    for (const item of items) {
      if (!item || typeof item !== 'object') throw new Error('Invalid variable');
      checkKeys(item, ['id', 'name', 'type', 'value', 'visible', 'theme', 'scale', 'position', 'offset'], 'variable');
      const name = validName(item.name, 'Variable name');
      if (names.has(name)) throw new Error(`Duplicate variable name in scope: ${name}`);
      names.add(name);
      if (item.type !== undefined && !['scalar', 'list'].includes(item.type)) throw new Error('Variable type must be scalar or list');
      const id = item.id === undefined ? randomUUID() : validName(item.id, 'Variable id');
      if (Object.hasOwn(project.variables, id)) throw new Error(`Duplicate variable id: ${id}`);
      const type = item.type === 'list' ? 'list' : 'any';
      Object.defineProperty(project.variables, id, { enumerable: true, configurable: true, writable: true, value: { id, name, type, is_global: !owner, ...(owner ? { current_entity: owner } : {}), value: type === 'list' ? [] : 0, visible: false, theme: 'common', scale: 1, position: { x: 0, y: 0 }, offset: { x: 0, y: 0 } } });
      project.variable_order.push(id);
      dataPatches.push({ id, ...Object.fromEntries(['value', 'visible', 'theme', 'scale', 'position', 'offset'].filter(k => Object.hasOwn(item, k)).map(k => [k, item[k]])) });
    }
  };
  const makeStyle = label => {
    const id = randomUUID();
    project.theatre.styles[id] = { id, name: label, rotate_center: { x: 0, y: 0 }, url: PLACEHOLDER, pivot: { x: 0.5, y: 0.5 } };
    return id;
  };
  const entity = (id, name, style) => ({ id, name, current_style_id: style, styles: [style], x: 0, y: 0, scale: 100, rotation: 0, rotation_type: 0, draggable: false, visible: true, workspace_offset: { x: 100, y: 100 }, block_data_json: workspace() });
  const addSource = (item, kind, id) => {
    if (item.file !== undefined) {
      if (typeof item.file !== 'string' || !item.file.trim()) throw new Error('Source file must be a nonempty path');
      entries.push({ kind, id, source: readSource(item.file), label: item.file });
    }
  };
  addVariables(config.variables);
  const entityFields = ['x', 'y', 'scale', 'rotation', 'rotation_type', 'visible', 'draggable'];
  const addProperties = (item, kind, id) => entityPatches.push({ kind, id, ...Object.fromEntries([...entityFields, ...(kind === 'actors' ? ['lock'] : [])].filter(k => Object.hasOwn(item, k)).map(k => [k, item[k]])) });
  const addImage = (item, kind, id, style) => {
    if (item.image === undefined) return;
    if (typeof item.image !== 'string' || !item.image.trim() || typeof readImage !== 'function') throw new Error('Image requires a PNG file path and image reader');
    const bytes = readImage(item.image);
    if (!Buffer.isBuffer(bytes)) throw new Error('Image reader must return a Buffer');
    const updated = applyAssetOperations(project, [{ type: 'replaceStyleImage', kind, entityId: id, styleId: style, dataUrl: `data:image/png;base64,${bytes.toString('base64')}` }]).project;
    project.theatre.styles[style] = updated.theatre.styles[style];
  };
  for (const scene of config.scenes) {
    if (!scene || typeof scene !== 'object' || !Array.isArray(scene.actors)) throw new Error('Each scene requires a name and actors array');
    checkKeys(scene, ['name', 'file', 'actors', 'variables', 'image', ...entityFields], 'scene');
    const name = validName(scene.name, 'Scene name');
    if (names.has(name)) throw new Error(`Duplicate scene name: ${name}`);
    names.add(name);
    const sceneId = randomUUID(), style = makeStyle('Background');
    project.theatre.scenes_order.push(sceneId);
    project.theatre.scenes[sceneId] = { ...entity(sceneId, name, style), screen_name: name, group_order: [] };
    project.broadcasts[sceneId] = [];
    addProperties(scene, 'scenes', sceneId);
    addVariables(scene.variables, sceneId);
    addImage(scene, 'scenes', sceneId, style);
    addSource(scene, 'scenes', sceneId);
    const actorNames = new Set();
    for (const actor of scene.actors) {
      if (!actor || typeof actor !== 'object') throw new Error('Invalid actor');
      checkKeys(actor, ['name', 'file', 'variables', 'image', 'lock', ...entityFields], 'actor');
      const actorName = validName(actor.name, 'Actor name');
      if (actorNames.has(actorName)) throw new Error(`Duplicate actor name in scene: ${actorName}`);
      actorNames.add(actorName);
      const actorId = randomUUID(), groupId = randomUUID(), actorStyle = makeStyle('Costume');
      project.theatre.actors[actorId] = { ...entity(actorId, actorName, actorStyle), scene: sceneId, lock: false };
      project.theatre.groups[groupId] = { id: groupId, name: '', is_fold: false, is_group: false, actors: [actorId], scene: sceneId, visible: true };
      project.theatre.scenes[sceneId].group_order.push(groupId);
      addProperties(actor, 'actors', actorId);
      addVariables(actor.variables, actorId);
      addImage(actor, 'actors', actorId, actorStyle);
      addSource(actor, 'actors', actorId);
    }
  }
  const configured = applyProperties(project, { version: 1, ...(config.size === undefined ? {} : { size: config.size }), entities: entityPatches, variables: dataPatches });
  return entries.length ? compileJavaScriptProject(configured, entries) : configured;
}
module.exports = { createStageProject };
