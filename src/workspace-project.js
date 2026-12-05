const fs = require('node:fs');
const path = require('node:path');

function entities(project) {
  if (!project.theatre || typeof project.theatre !== 'object') throw new Error('Project has no theatre');
  return ['scenes', 'actors'].flatMap(kind => Object.entries(project.theatre[kind] || {}).map(([id, value]) => ({ kind, id, value })));
}

function validateWorkspace(workspace, label) {
  if (!workspace || typeof workspace !== 'object' || !workspace.blocks || !workspace.connections || !workspace.comments) throw new Error(`${label}: invalid workspace`);
  const blocks = workspace.blocks;
  const incoming = new Map();
  for (const [parent, children] of Object.entries(workspace.connections)) {
    if (!blocks[parent]) throw new Error(`${label}: connection source ${parent} does not exist`);
    for (const [child, connection] of Object.entries(children)) {
      if (!blocks[child]) throw new Error(`${label}: connection target ${child} does not exist`);
      if (incoming.has(child)) throw new Error(`${label}: block ${child} has multiple parents`);
      if (!connection || !['next', 'input'].includes(connection.type)) throw new Error(`${label}: unsupported connection for ${child}`);
      incoming.set(child, parent);
    }
  }
  for (const [id, block] of Object.entries(blocks)) {
    if (block.id !== id) throw new Error(`${label}: block id mismatch ${id}`);
    if ((block.parent_id ?? null) !== (incoming.get(id) ?? null)) throw new Error(`${label}: parent mismatch ${id}`);
    const seen = new Set([id]);
    let parent = incoming.get(id);
    while (parent) {
      if (seen.has(parent)) throw new Error(`${label}: cycle at ${id}`);
      seen.add(parent);
      parent = incoming.get(parent);
    }
  }
}

function exportProject(project, directory) {
  if (fs.existsSync(directory)) throw new Error(`Output directory already exists: ${directory}`);
  const entries = entities(project).filter(({ value }) => value.block_data_json != null);
  for (const entry of entries) validateWorkspace(entry.value.block_data_json, `${entry.kind}/${entry.id}`);
  fs.mkdirSync(directory, { recursive: true });
  const manifest = { version: 1, projectName: project.project_name, workspaces: [] };
  for (const { kind, id, value } of entries) {
    const file = `${kind}-${id}.json`;
    if (!/^(scenes|actors)-[a-zA-Z0-9-]+\.json$/.test(file)) throw new Error(`Unsupported entity ID: ${id}`);
    fs.writeFileSync(path.join(directory, file), JSON.stringify(value.block_data_json, null, 2) + '\n', { flag: 'wx' });
    manifest.workspaces.push({ kind, id, name: value.name, file });
  }
  fs.writeFileSync(path.join(directory, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
  return manifest;
}

function buildProject(template, directory) {
  const manifest = JSON.parse(fs.readFileSync(path.join(directory, 'manifest.json'), 'utf8'));
  if (manifest.version !== 1 || !Array.isArray(manifest.workspaces)) throw new Error('Unsupported project manifest');
  const result = structuredClone(template);
  const expected = entities(result).filter(({ value }) => value.block_data_json != null);
  if (manifest.workspaces.length !== expected.length) throw new Error('Manifest does not cover every template workspace');
  const seen = new Set();
  for (const entry of manifest.workspaces) {
    const key = `${entry.kind}/${entry.id}`;
    if (seen.has(key)) throw new Error(`Duplicate workspace ${key}`);
    seen.add(key);
    if (!['actors', 'scenes'].includes(entry.kind) || !result.theatre[entry.kind]?.[entry.id] || !/^(scenes|actors)-[a-zA-Z0-9-]+\.json$/.test(entry.file) || entry.file !== `${entry.kind}-${entry.id}.json`) throw new Error(`Invalid workspace entry ${key}`);
    const workspace = JSON.parse(fs.readFileSync(path.join(directory, entry.file), 'utf8'));
    validateWorkspace(workspace, key);
    result.theatre[entry.kind][entry.id].block_data_json = workspace;
  }
  for (const entry of expected) if (!seen.has(`${entry.kind}/${entry.id}`)) throw new Error(`Missing workspace ${entry.kind}/${entry.id}`);
  return result;
}

module.exports = { exportProject, buildProject, validateWorkspace };
