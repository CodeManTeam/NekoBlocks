'use strict';
const { randomUUID } = require('node:crypto');
const { inflateSync } = require('node:zlib');
const own = (o, k) => Object.hasOwn(o || {}, k);
function checkProject(p) {
  const t = p?.theatre;
  if (
    !t ||
    !t.scenes ||
    !t.actors ||
    !t.styles ||
    !t.groups ||
    !Array.isArray(t.scenes_order)
  )
    throw new Error('Project theatre metadata is incomplete');
  return t;
}
function entity(t, kind, id) {
  if (
    !['actors', 'scenes'].includes(kind) ||
    typeof id !== 'string' ||
    !own(t[kind], id) ||
    t[kind][id].id !== id
  )
    throw new Error(`Unknown ${kind} entity ${id}`);
  return t[kind][id];
}
function name(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 200)
    throw new Error('Name must be a nonempty string of at most 200 characters');
  return value;
}
function styles(t, e) {
  if (
    !Array.isArray(e.styles) ||
    !e.styles.length ||
    new Set(e.styles).size !== e.styles.length ||
    !e.styles.includes(e.current_style_id) ||
    e.styles.some((id) => !own(t.styles, id) || t.styles[id]?.id !== id)
  )
    throw new Error('Invalid entity style references');
  return e.styles;
}
function references(value, needle) {
  if (value === needle) return true;
  if (typeof value === 'string') {
    if (needle.length >= 8 && value.includes(needle)) return true;
    if (needle.length < 8) {
      const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp('(?:["\'>\\s=])' + escaped + '(?:["\'<\\s])').test(value))
        return true;
    }
  }
  if (!value || typeof value !== 'object') return false;
  return Object.entries(value).some(
    ([key, val]) => references(key, needle) || references(val, needle),
  );
}
function ensureNoReferences(p, id, label) {
  if (references(p, id)) throw new Error(`${label} is still referenced: ${id}`);
}
function cloneStyle(t, id) {
  const old = t.styles[id];
  if (!old || old.id !== id) throw new Error(`Unknown style ${id}`);
  const newId = randomUUID(),
    copy = structuredClone(old);
  copy.id = newId;
  t.styles[newId] = copy;
  return newId;
}
function cloneStyles(t, e) {
  const old = styles(t, e),
    ids = old.map((id) => cloneStyle(t, id));
  return {
    styles: ids,
    current_style_id: ids[old.indexOf(e.current_style_id)],
  };
}
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const b of bytes) {
    crc ^= b;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function pngDimensions(dataUrl) {
  if (
    typeof dataUrl !== 'string' ||
    !/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(dataUrl)
  )
    throw new Error('Image must be a PNG data URL');
  const encoded = dataUrl.slice('data:image/png;base64,'.length);
  if (encoded.length > 14_000_000 || encoded.length % 4 !== 0)
    throw new Error('PNG is too large or has invalid base64');
  const b = Buffer.from(encoded, 'base64');
  if (
    b.toString('base64') !== encoded ||
    b.length < 57 ||
    !b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    throw new Error('Invalid PNG image');
  let pos = 8,
    w = 0,
    h = 0,
    depth = 0,
    color = 0,
    channels = 0,
    seenIHDR = false,
    seenIEND = false,
    seenPalette = false,
    parts = [];
  while (pos + 12 <= b.length) {
    const len = b.readUInt32BE(pos);
    if (len > b.length - pos - 12) throw new Error('Invalid PNG chunk');
    const type = b.toString('ascii', pos + 4, pos + 8),
      payload = b.subarray(pos + 8, pos + 8 + len);
    if (
      crc32(b.subarray(pos + 4, pos + 8 + len)) !==
      b.readUInt32BE(pos + 8 + len)
    )
      throw new Error('Invalid PNG checksum');
    if (!seenIHDR) {
      if (type !== 'IHDR' || len !== 13) throw new Error('Invalid PNG header');
      w = payload.readUInt32BE(0);
      h = payload.readUInt32BE(4);
      if (!w || !h || w > 8192 || h > 8192 || w * h > 16_777_216)
        throw new Error('PNG dimensions exceed limits');
      depth = payload[8];
      color = payload[9];
      const formats = {
        0: [1, 2, 4, 8, 16],
        2: [8, 16],
        3: [1, 2, 4, 8],
        4: [8, 16],
        6: [8, 16],
      };
      if (
        !formats[color]?.includes(depth) ||
        payload[10] !== 0 ||
        payload[11] !== 0 ||
        payload[12] !== 0
      )
        throw new Error('Unsupported PNG format or interlace');
      channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[color];
      seenIHDR = true;
    } else if (type === 'IHDR') throw new Error('Duplicate PNG header');
    if (type === 'PLTE') seenPalette = true;
    if (type === 'IDAT') parts.push(payload);
    pos += len + 12;
    if (type === 'IEND') {
      if (len !== 0) throw new Error('Invalid PNG end');
      seenIEND = true;
      break;
    }
  }
  if (
    !seenIEND ||
    pos !== b.length ||
    !parts.length ||
    (color === 3 && !seenPalette)
  )
    throw new Error('Incomplete PNG');
  let raw;
  try {
    raw = inflateSync(Buffer.concat(parts), { maxOutputLength: 67_108_864 });
  } catch {
    throw new Error('Invalid or oversized PNG data');
  }
  const stride = Math.ceil((w * channels * depth) / 8) + 1;
  if (raw.length !== stride * h) throw new Error('Invalid PNG scanlines');
  for (let row = 0; row < h; row++)
    if (raw[row * stride] > 4) throw new Error('Invalid PNG filter');
  return { width: w, height: h };
}
function wavInfo(dataUrl) {
  if (
    typeof dataUrl !== 'string' ||
    !/^data:audio\/wav;base64,[A-Za-z0-9+/]+={0,2}$/.test(dataUrl)
  )
    throw new Error('Audio must be a WAV data URL');
  const encoded = dataUrl.slice('data:audio/wav;base64,'.length);
  if (encoded.length > 28_000_000 || encoded.length % 4 !== 0)
    throw new Error('WAV is too large or has invalid base64');
  const b = Buffer.from(encoded, 'base64');
  if (
    b.toString('base64') !== encoded ||
    b.length < 44 ||
    b.toString('ascii', 0, 4) !== 'RIFF' ||
    b.toString('ascii', 8, 12) !== 'WAVE' ||
    b.readUInt32LE(4) !== b.length - 8
  )
    throw new Error('Invalid WAV header');
  let p = 12,
    fmt = null,
    dataLen = 0;
  while (p + 8 <= b.length) {
    const type = b.toString('ascii', p, p + 4),
      len = b.readUInt32LE(p + 4),
      start = p + 8,
      end = start + len;
    if (end > b.length) throw new Error('Invalid WAV chunk');
    if (type === 'fmt ') {
      if (fmt || len < 16) throw new Error('Invalid WAV format');
      fmt = {
        format: b.readUInt16LE(start),
        channels: b.readUInt16LE(start + 2),
        rate: b.readUInt32LE(start + 4),
        byteRate: b.readUInt32LE(start + 8),
        align: b.readUInt16LE(start + 12),
        bits: b.readUInt16LE(start + 14),
      };
    }
    if (type === 'data') dataLen += len;
    p = end + (len % 2);
  }
  if (
    p !== b.length ||
    !fmt ||
    fmt.format !== 1 ||
    ![1, 2].includes(fmt.channels) ||
    ![8, 16, 24, 32].includes(fmt.bits) ||
    fmt.rate < 8000 ||
    fmt.rate > 192000 ||
    fmt.align !== (fmt.channels * fmt.bits) / 8 ||
    fmt.byteRate !== fmt.rate * fmt.align ||
    !dataLen ||
    dataLen % fmt.align
  )
    throw new Error('Unsupported or invalid PCM WAV');
  return fmt;
}
function listAssets(p) {
  const t = checkProject(p);
  if (
    new Set(t.scenes_order).size !== t.scenes_order.length ||
    t.scenes_order.length !== Object.keys(t.scenes).length
  )
    throw new Error('Scene order must contain every scene exactly once');
  const seenActors = new Set();
  const scenes = t.scenes_order.map((id) => {
    const scene = entity(t, 'scenes', id);
    const summary = (kind, id) => {
      const e = entity(t, kind, id);
      return {
        id,
        name: e.name,
        styles: styles(t, e).map((s) => ({ id: s, name: t.styles[s].name })),
        currentStyleId: e.current_style_id,
      };
    };
    const actorIds = [],
      groupByActor = new Map(),
      groups = [];
    for (const groupId of scene.group_order || []) {
      const group = t.groups[groupId];
      if (!group || group.scene !== id || !Array.isArray(group.actors))
        throw new Error(`Invalid group ${groupId}`);
      actorIds.push(...group.actors);
      for (const actorId of group.actors) groupByActor.set(actorId, groupId);
      groups.push({
        id: groupId,
        name: group.name,
        isGroup: !!group.is_group,
        actors: [...group.actors],
      });
    }
    if (new Set(actorIds).size !== actorIds.length)
      throw new Error(`Duplicate actor in scene ${id}`);
    return {
      ...summary('scenes', id),
      screenName: scene.screen_name,
      groups,
      actors: actorIds.map((actorId) => {
        const a = entity(t, 'actors', actorId);
        if (a.scene !== id) throw new Error(`Actor scene mismatch ${actorId}`);
        if (seenActors.has(actorId))
          throw new Error(`Actor listed in multiple scenes: ${actorId}`);
        seenActors.add(actorId);
        return {
          ...summary('actors', actorId),
          groupId: groupByActor.get(actorId),
        };
      }),
    };
  });
  if (seenActors.size !== Object.keys(t.actors).length)
    throw new Error('Some actors are absent from scene groups');
  const audioMap = p.audio || {},
    audioIds = p.audio_order || [];
  if (
    !Array.isArray(audioIds) ||
    new Set(audioIds).size !== audioIds.length ||
    audioIds.length !== Object.keys(audioMap).length ||
    audioIds.some((id) => !own(audioMap, id) || audioMap[id]?.id !== id)
  )
    throw new Error('Audio order must contain every audio exactly once');
  const audio = audioIds.map((id) => ({ id, name: audioMap[id].name }));
  return { scenes, audio };
}
function copyActorWithScripts(project, op) {
  let p = project,
    t = checkProject(p);
  const src = entity(t, 'actors', op.templateId);
  if (src.scene !== op.sceneId)
    throw new Error('Scripted copy requires the original scene');
  if (
    Object.keys(src.block_data_json?.comments || {}).length ||
    Object.values(src.block_data_json?.blocks || {}).some(
      (b) => b.comment != null,
    )
  )
    throw new Error('Scripted copy does not yet support block comments');
  if (!Array.isArray(p.variable_order))
    throw new Error('Project variable order is missing');
  const { decompileEntity } = require('../compiler/source-decompiler'),
    { compileSource } = require('../compiler/source-compiler');
  const source = decompileEntity(p, 'actors', op.templateId),
    added = applyAssetOperations(p, [
      {
        type: 'addActor',
        templateId: op.templateId,
        sceneId: op.sceneId,
        name: op.name,
      },
    ]);
  p = added.project;
  t = checkProject(p);
  const id = added.results[0].id,
    newActor = t.actors[id],
    variableMap = new Map(),
    styleMap = new Map(src.styles.map((v, i) => [v, newActor.styles[i]]));
  for (const v of source.variables) {
    if (!v.global) {
      const old = p.variables[v.id];
      if (!old || old.current_entity !== op.templateId)
        throw new Error('Local variable metadata is inconsistent');
      const newId = randomUUID(),
        copy = structuredClone(old);
      copy.id = newId;
      copy.current_entity = id;
      p.variables[newId] = copy;
      p.variable_order.push(newId);
      variableMap.set(v.id, newId);
      v.id = newId;
      v.entityId = id;
    }
  }
  source.entities[0].id = id;
  function remap(value) {
    if (!value || typeof value !== 'object') return;
    for (const [key, item] of Object.entries(value)) {
      if (key === 'variableId' && variableMap.has(item))
        value[key] = variableMap.get(item);
      else if (key === 'styleId' && styleMap.has(item))
        value[key] = styleMap.get(item);
      else remap(item);
    }
  }
  remap(source.entities[0]);
  for (const oldId of [...variableMap.keys(), ...styleMap.keys()])
    if (references(source.entities[0], oldId))
      throw new Error(`Scripted copy has an unsupported reference to ${oldId}`);
  p = compileSource(p, source, { scoped: true });
  t = checkProject(p);
  return {
    project: p,
    result: {
      type: op.type,
      id,
      groupId: added.results[0].groupId,
      variableIds: Object.fromEntries(variableMap),
    },
  };
}
function applyAssetOperations(project, operations) {
  if (!Array.isArray(operations))
    throw new Error('Operations must be an array');
  let p = structuredClone(project),
    t = checkProject(p);
  const results = [];
  for (const op of operations) {
    if (!op || typeof op !== 'object' || typeof op.type !== 'string')
      throw new Error('Invalid asset operation');
    let result = { type: op.type };
    if (op.type === 'addActor') {
      const src = entity(t, 'actors', op.templateId),
        scene = entity(t, 'scenes', op.sceneId);
      if (!Array.isArray(scene.group_order))
        throw new Error('Scene group order is missing');
      const id = randomUUID(),
        groupId = randomUUID(),
        copy = structuredClone(src);
      Object.assign(copy, cloneStyles(t, src), {
        id,
        name: name(op.name),
        scene: op.sceneId,
        block_data_json: { blocks: {}, connections: {}, comments: {} },
      });
      t.actors[id] = copy;
      t.groups[groupId] = {
        id: groupId,
        name: '',
        is_fold: false,
        is_group: false,
        actors: [id],
        scene: op.sceneId,
        visible: true,
      };
      scene.group_order.push(groupId);
      result = { ...result, id, groupId };
    } else if (op.type === 'copyActorWithScripts') {
      const copied = copyActorWithScripts(p, op);
      p = copied.project;
      t = checkProject(p);
      result = copied.result;
    } else if (op.type === 'addScene') {
      const src = entity(t, 'scenes', op.templateId),
        id = randomUUID(),
        copy = structuredClone(src);
      if (
        !p.broadcasts ||
        typeof p.broadcasts !== 'object' ||
        Array.isArray(p.broadcasts)
      )
        throw new Error('Project broadcasts metadata is missing');
      Object.assign(copy, cloneStyles(t, src), {
        id,
        screen_name: name(op.name),
        group_order: [],
        block_data_json: { blocks: {}, connections: {}, comments: {} },
      });
      if (Array.isArray(copy.videos)) copy.videos = [];
      t.scenes[id] = copy;
      t.scenes_order.push(id);
      p.broadcasts[id] = [];
      result = { ...result, id };
    } else if (op.type === 'copyVideoFromProject') {
      const source = op.sourceProject?.theatre?.videos,
        video = own(source, op.videoId) ? source[op.videoId] : null;
      if (
        !t.videos ||
        typeof t.videos !== 'object' ||
        Array.isArray(t.videos) ||
        Object.keys(t.videos).length
      )
        throw new Error('Target project must have an empty video collection');
      if (
        typeof op.videoId !== 'string' ||
        !op.videoId ||
        !video ||
        video.id !== op.videoId ||
        typeof video.name !== 'string' ||
        typeof video.url !== 'string' ||
        !Number.isFinite(video.width) ||
        video.width <= 0 ||
        !Number.isFinite(video.height) ||
        video.height <= 0
      )
        throw new Error('Source project video metadata is invalid');
      Object.defineProperty(t.videos, video.id, {
        value: structuredClone(video),
        enumerable: true,
        writable: true,
        configurable: true,
      });
      result = { ...result, id: video.id };
    } else if (op.type === 'importMidi') {
      const midiName = name(op.name),
        id = randomUUID(),
        data = require('./midi-import').parseMidiDataUrl(op.dataUrl, midiName),
        sourceProject = {
          midimusic: [[id, { id, name: midiName, data, vol: 100, mode: 0 }]],
          midi_order: [id],
        },
        added = applyAssetOperations(p, [
          { type: 'copyMidiFromProject', sourceProject, midiId: id },
        ]);
      p = added.project;
      t = checkProject(p);
      result = { ...result, id };
    } else if (op.type === 'copyMidiFromProject') {
      const source = op.sourceProject?.midimusic,
        sourceOrder = op.sourceProject?.midi_order;
      if (
        !Array.isArray(p.midimusic) ||
        !Array.isArray(p.midi_order) ||
        !Array.isArray(source) ||
        !Array.isArray(sourceOrder)
      )
        throw new Error('Project MIDI metadata is missing');
      if (
        p.midimusic.length !== p.midi_order.length ||
        new Set(p.midi_order).size !== p.midi_order.length ||
        p.midimusic.some(
          (v) =>
            !Array.isArray(v) ||
            v.length !== 2 ||
            v[0] !== v[1]?.id ||
            !p.midi_order.includes(v[0]),
        ) ||
        new Set(p.midimusic.map((v) => v[0])).size !== p.midimusic.length
      )
        throw new Error('Target project MIDI metadata is invalid');
      const matches = source.filter(
        (v) => Array.isArray(v) && v[0] === op.midiId,
      );
      if (
        typeof op.midiId !== 'string' ||
        !op.midiId ||
        matches.length !== 1 ||
        matches[0].length !== 2 ||
        sourceOrder.filter((id) => id === op.midiId).length !== 1 ||
        matches[0][1]?.id !== op.midiId ||
        typeof matches[0][1]?.name !== 'string' ||
        !matches[0][1]?.data?.header ||
        !Array.isArray(matches[0][1]?.data?.tracks)
      )
        throw new Error('Source project MIDI metadata is invalid');
      if (p.midi_order.includes(op.midiId))
        throw new Error('MIDI ID already exists');
      if (p.midimusic.some((v) => v[1].name === matches[0][1].name))
        throw new Error('MIDI name already exists');
      const copy = structuredClone(matches[0]);
      p.midimusic.push(copy);
      p.midi_order.push(op.midiId);
      result = { ...result, id: op.midiId };
    } else if (op.type === 'importAudio') {
      if (
        !p.audio ||
        typeof p.audio !== 'object' ||
        Array.isArray(p.audio) ||
        !Array.isArray(p.audio_order)
      )
        throw new Error('Project audio metadata is missing');
      const audioName = name(op.name);
      if (Object.values(p.audio).some((a) => a?.name === audioName))
        throw new Error('Audio name already exists');
      wavInfo(op.dataUrl);
      const id = randomUUID();
      p.audio[id] = {
        id,
        name: audioName,
        effects: [],
        volume: 1,
        playback_rate: 1,
        url: op.dataUrl,
      };
      p.audio_order.push(id);
      result = { ...result, id };
    } else if (op.type === 'reorderAudio') {
      if (
        !p.audio ||
        !Array.isArray(p.audio_order) ||
        !Array.isArray(op.audioIds) ||
        op.audioIds.length !== p.audio_order.length ||
        new Set(op.audioIds).size !== op.audioIds.length ||
        op.audioIds.some((id) => !p.audio_order.includes(id))
      )
        throw new Error('Audio order must be a permutation');
      p.audio_order = [...op.audioIds];
    } else if (op.type === 'renameAudio') {
      if (!p.audio || !own(p.audio, op.audioId))
        throw new Error('Unknown audio');
      const audio = p.audio[op.audioId],
        old = name(audio.name),
        newName = name(op.name);
      if (
        Object.entries(p.audio).some(
          ([id, a]) => id !== op.audioId && a?.name === newName,
        )
      )
        throw new Error('Audio name already exists');
      if (old !== newName) {
        delete p.audio[op.audioId];
        try {
          ensureNoReferences(p, old, 'Audio name');
        } finally {
          p.audio[op.audioId] = audio;
        }
        audio.name = newName;
      }
    } else if (op.type === 'removeAudio') {
      if (
        !p.audio ||
        !Array.isArray(p.audio_order) ||
        !own(p.audio, op.audioId)
      )
        throw new Error('Unknown audio');
      const audio = p.audio[op.audioId];
      delete p.audio[op.audioId];
      p.audio_order = p.audio_order.filter((id) => id !== op.audioId);
      ensureNoReferences(p, op.audioId, 'Audio');
      if (typeof audio.name === 'string' && audio.name)
        ensureNoReferences(p, audio.name, 'Audio name');
    } else if (op.type === 'reorderScenes') {
      const ids = op.sceneIds,
        old = t.scenes_order;
      if (
        !Array.isArray(ids) ||
        ids.length !== old.length ||
        new Set(ids).size !== ids.length ||
        ids.some((id) => !old.includes(id))
      )
        throw new Error('Scene order must be a permutation');
      t.scenes_order = [...ids];
    } else if (op.type === 'reorderGroups') {
      const scene = entity(t, 'scenes', op.sceneId),
        old = scene.group_order,
        ids = op.groupIds;
      if (
        !Array.isArray(old) ||
        !Array.isArray(ids) ||
        ids.length !== old.length ||
        new Set(ids).size !== ids.length ||
        ids.some((id) => !old.includes(id))
      )
        throw new Error('Group order must be a permutation');
      scene.group_order = [...ids];
    } else if (op.type === 'renameStyle') {
      const e = entity(t, op.kind, op.entityId);
      if (!styles(t, e).includes(op.styleId))
        throw new Error('Style does not belong to entity');
      const owners = ['actors', 'scenes']
        .flatMap((kind) => Object.values(t[kind]))
        .filter((item) => item.styles?.includes(op.styleId));
      if (owners.length !== 1)
        throw new Error('Shared style cannot be renamed');
      t.styles[op.styleId].name = name(op.name);
    } else if (op.type === 'copyStyle') {
      const target = entity(t, op.kind, op.entityId),
        source = entity(t, op.sourceKind, op.sourceEntityId);
      styles(t, target);
      styles(t, source);
      if (!source.styles.includes(op.styleId))
        throw new Error('Style does not belong to source entity');
      const id = cloneStyle(t, op.styleId);
      if (op.name !== undefined) t.styles[id].name = name(op.name);
      target.styles.push(id);
      result = { ...result, id };
    } else if (op.type === 'importImages') {
      const e = entity(t, op.kind, op.entityId);
      styles(t, e);
      if (
        !Array.isArray(op.images) ||
        op.images.length < 1 ||
        op.images.length > 100
      )
        throw new Error('Provide 1 to 100 PNG images');
      const ids = [];
      for (const image of op.images) {
        if (!image || typeof image !== 'object')
          throw new Error('Invalid image');
        const imageName = name(image.name),
          { width, height } = pngDimensions(image.dataUrl),
          id = randomUUID();
        t.styles[id] = {
          id,
          name: imageName,
          rotate_center: { x: 0, y: 0 },
          url: image.dataUrl,
          pivot: { x: width / 2, y: height / 2 },
        };
        e.styles.push(id);
        ids.push(id);
      }
      result = { ...result, ids };
    } else if (op.type === 'replaceStyleImage') {
      const e = entity(t, op.kind, op.entityId);
      if (!styles(t, e).includes(op.styleId))
        throw new Error('Style does not belong to entity');
      const owners = ['actors', 'scenes']
        .flatMap((kind) => Object.values(t[kind]))
        .filter((item) => item.styles?.includes(op.styleId));
      if (owners.length !== 1)
        throw new Error('Shared style cannot be replaced');
      const { width, height } = pngDimensions(op.dataUrl),
        style = t.styles[op.styleId];
      style.url = op.dataUrl;
      delete style.cdn_url;
      style.rotate_center = { x: 0, y: 0 };
      style.pivot = { x: width / 2, y: height / 2 };
      result = { ...result, id: op.styleId };
    } else if (op.type === 'pruneUnreferencedStyles') {
      const removed = [];
      for (const [id, style] of Object.entries(t.styles)) {
        delete t.styles[id];
        if (references(p, id)) t.styles[id] = style;
        else removed.push(id);
      }
      result = { ...result, ids: removed };
    } else if (op.type === 'selectStyle') {
      const e = entity(t, op.kind, op.entityId);
      if (!styles(t, e).includes(op.styleId))
        throw new Error('Style does not belong to entity');
      e.current_style_id = op.styleId;
    } else if (op.type === 'reorderStyles') {
      const e = entity(t, op.kind, op.entityId),
        old = styles(t, e),
        ids = op.styleIds;
      if (
        !Array.isArray(ids) ||
        ids.length !== old.length ||
        new Set(ids).size !== ids.length ||
        ids.some((id) => !old.includes(id))
      )
        throw new Error('Style order must be a permutation of existing styles');
      e.styles = [...ids];
    } else if (op.type === 'removeStyle') {
      const e = entity(t, op.kind, op.entityId),
        old = styles(t, e);
      if (!old.includes(op.styleId))
        throw new Error('Style does not belong to entity');
      if (old.length === 1) throw new Error('Cannot remove the last style');
      if (e.current_style_id === op.styleId) {
        if (!old.includes(op.nextStyleId) || op.nextStyleId === op.styleId)
          throw new Error(
            'Select another existing style before removing the current style',
          );
        e.current_style_id = op.nextStyleId;
      }
      e.styles = e.styles.filter((id) => id !== op.styleId);
      const saved = t.styles[op.styleId];
      delete t.styles[op.styleId];
      try {
        ensureNoReferences(p, op.styleId, 'Style');
      } catch (error) {
        t.styles[op.styleId] = saved;
        throw error;
      }
    } else if (op.type === 'removeActor') {
      const a = entity(t, 'actors', op.entityId),
        scene = entity(t, 'scenes', a.scene);
      const groups = (scene.group_order || []).filter((g) =>
        t.groups[g]?.actors?.includes(op.entityId),
      );
      if (groups.length !== 1)
        throw new Error('Actor must belong to exactly one group');
      const group = t.groups[groups[0]];
      if (group.scene !== a.scene) throw new Error('Group scene mismatch');
      group.actors = group.actors.filter((id) => id !== op.entityId);
      if (!group.actors.length) {
        delete t.groups[group.id];
        scene.group_order = scene.group_order.filter((id) => id !== group.id);
        ensureNoReferences(p, group.id, 'Group');
      }
      delete t.actors[op.entityId];
      ensureNoReferences(p, op.entityId, 'Actor');
    } else if (op.type === 'removeScene') {
      const s = entity(t, 'scenes', op.entityId);
      if (t.scenes_order.length < 2)
        throw new Error('Cannot remove the last scene');
      if (
        (s.group_order || []).length ||
        Object.values(t.actors).some((a) => a.scene === op.entityId)
      )
        throw new Error('Scene must be empty before removal');
      delete t.scenes[op.entityId];
      t.scenes_order = t.scenes_order.filter((id) => id !== op.entityId);
      if (p.broadcasts) delete p.broadcasts[op.entityId];
      ensureNoReferences(p, op.entityId, 'Scene');
    } else throw new Error(`Unknown asset operation ${op.type}`);
    results.push(result);
  }
  return { project: p, results };
}
module.exports = { listAssets, applyAssetOperations };
