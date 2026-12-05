const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { compileJavaScriptProject } = require('../src/compiler/javascript-project');

const workspace = () => ({ blocks: {}, connections: {}, comments: {} });
const template = () => ({ variables: { a: { id: 'a', name: 'i', type: 'any', is_global: false, current_entity: 'a', value: 1 }, b: { id: 'b', name: 'i', type: 'any', is_global: false, current_entity: 'b', value: 2 } }, variable_order: ['a', 'b'], broadcasts: { scene: [] }, theatre: { scenes: { scene: { block_data_json: workspace() } }, actors: { a: { scene: 'scene', block_data_json: workspace() }, b: { scene: 'scene', block_data_json: workspace() } } } });

test('multiple entities share new globals, retain local IDs and register messages', () => {
  const original = template();
  const result = compileJavaScriptProject(original, [
    { kind: 'actors', id: 'a', source: 'let score = 0; onMessage("go", () => { i = score; });' },
    { kind: 'actors', id: 'b', source: 'let score = 0; onStart(() => { i = score + 1; broadcastAndWait("go"); });' }
  ]);
  const globals = Object.values(result.variables).filter(v => v.name === 'score');
  assert.equal(globals.length, 1);
  assert.deepEqual(result.broadcasts.scene, ['go']);
  for (const id of ['a', 'b']) assert.equal(Object.values(result.theatre.actors[id].block_data_json.blocks).find(block => block.type === 'variables_set').fields.VAR, id);
  assert.deepEqual(original, template());
  assert.throws(() => compileJavaScriptProject(original, [{ kind: 'actors', id: 'a', source: 'let score = 0;' }, { kind: 'actors', id: 'b', source: 'let score = 2;' }]), /initial value differs/);
});

test('CLI leaves no output when a later entity fails and refuses duplicate targets', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kitten-project-'));
  try {
    fs.writeFileSync(path.join(dir, 'template.bcm4'), JSON.stringify(template()));
    fs.writeFileSync(path.join(dir, 'a.js'), 'onStart(() => {});');
    fs.writeFileSync(path.join(dir, 'b.js'), 'onStart(() => { while (true) {} });');
    const manifest = { version: 1, entities: [{ kind: 'actors', id: 'a', file: 'a.js' }, { kind: 'actors', id: 'b', file: 'b.js' }] };
    fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify(manifest));
    const output = path.join(dir, 'out.bcm4');
    const run = () => spawnSync(process.execPath, [path.join(__dirname, '../src/cli/javascript-project-cli.js'), path.join(dir, 'template.bcm4'), path.join(dir, 'project.json'), output], { encoding: 'utf8' });
    const failure = run();
    assert.notEqual(failure.status, 0);
    assert.match(failure.stderr, /b\.js: 1:17: Unsupported statement/);
    assert.equal(fs.existsSync(output), false);
    manifest.entities[1].id = 'a';
    fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify(manifest));
    assert.match(run().stderr, /Duplicate entity/);
    manifest.entities.pop();
    fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify(manifest));
    fs.writeFileSync(output, 'existing');
    assert.notEqual(run().status, 0);
    assert.equal(fs.readFileSync(output, 'utf8'), 'existing');
    assert.equal(fs.readdirSync(dir).filter(name => name.startsWith('.kitten-')).length, 0);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
