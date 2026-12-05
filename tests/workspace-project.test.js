const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { exportProject, buildProject, validateWorkspace } = require('../src/project/workspace-project');

test('exports and rebuilds the complete project without changing unrelated data', t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'kitten-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const workspace = { blocks: { a: { id: 'a', parent_id: null }, b: { id: 'b', parent_id: 'a' } }, connections: { a: { b: { type: 'next' } }, b: {} }, comments: {} };
  const project = { theatre: { actors: { 'actor-1': { name: 'actor', block_data_json: workspace } }, scenes: {} }, asset: 'preserved' };
  const directory = path.join(temp, 'project');
  exportProject(project, directory);
  assert.deepEqual(buildProject(project, directory), project);
  const manifest = JSON.parse(fs.readFileSync(path.join(directory, 'manifest.json')));
  manifest.workspaces[0].file = '../other.json';
  fs.writeFileSync(path.join(directory, 'manifest.json'), JSON.stringify(manifest));
  assert.throws(() => buildProject(project, directory), /Invalid workspace/);
});

test('rejects invalid connections and cycles', () => {
  assert.throws(() => validateWorkspace({ blocks: { a: { id: 'a', parent_id: 'a' } }, connections: { a: { a: { type: 'next' } } }, comments: {} }, 'test'), /cycle/);
  assert.throws(() => validateWorkspace({ blocks: { a: { id: 'a', parent_id: null } }, connections: { a: { b: { type: 'next' } } }, comments: {} }, 'test'), /does not exist/);
});
