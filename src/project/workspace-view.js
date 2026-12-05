const fs = require('node:fs');
const path = require('node:path');
const { validateWorkspace } = require('./workspace-project');

function createView(workspace) {
  validateWorkspace(workspace, 'workspace');
  const visited = new Set();
  function render(id) {
    if (visited.has(id)) throw new Error(`Block visited twice: ${id}`);
    visited.add(id);
    const block = workspace.blocks[id];
    const inputs = {};
    let next = null;
    for (const [child, connection] of Object.entries(workspace.connections[id] || {})) {
      if (connection.type === 'next') {
        if (next !== null) throw new Error(`Multiple next connections for ${id}`);
        next = render(child);
      } else {
        const key = connection.input_name;
        if (Object.hasOwn(inputs, key)) throw new Error(`Duplicate input ${key} for ${id}`);
        inputs[key] = { kind: connection.input_type, block: render(child) };
      }
    }
    const result = { id, type: block.type };
    if (block.is_shadow) result.shadow = true;
    if (block.disabled) result.disabled = true;
    if (Object.keys(block.fields || {}).length) result.fields = block.fields;
    if (block.mutation) result.mutation = block.mutation;
    if (Object.keys(inputs).length) result.inputs = inputs;
    if (next) result.next = next;
    return result;
  }
  const roots = Object.entries(workspace.blocks).filter(([, block]) => block.parent_id == null).map(([id]) => render(id));
  if (visited.size !== Object.keys(workspace.blocks).length) throw new Error('Some blocks are unreachable');
  return { roots, blockCount: visited.size };
}

function exportViews(sourceDir, outputDir) {
  if (fs.existsSync(outputDir)) throw new Error(`Output directory already exists: ${outputDir}`);
  const manifest = JSON.parse(fs.readFileSync(path.join(sourceDir, 'manifest.json'), 'utf8'));
  if (manifest.version !== 1 || !Array.isArray(manifest.workspaces)) throw new Error('Unsupported project manifest');
  const views = manifest.workspaces.map(entry => {
    if (!['actors', 'scenes'].includes(entry.kind) || !/^[a-zA-Z0-9-]+$/.test(entry.id) || entry.file !== `${entry.kind}-${entry.id}.json`) throw new Error('Invalid workspace entry');
    return { entry, view: createView(JSON.parse(fs.readFileSync(path.join(sourceDir, entry.file), 'utf8'))) };
  });
  fs.mkdirSync(outputDir, { recursive: true });
  const summary = views.map(({ entry, view }) => {
    fs.writeFileSync(path.join(outputDir, entry.file), JSON.stringify(view, null, 2) + '\n', { flag: 'wx' });
    return { kind: entry.kind, id: entry.id, name: entry.name, file: entry.file, blocks: view.blockCount, scripts: view.roots.length };
  });
  fs.writeFileSync(path.join(outputDir, 'index.json'), JSON.stringify(summary, null, 2) + '\n', { flag: 'wx' });
  return summary;
}

module.exports = { createView, exportViews };
