'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createStageProject } = require('../src/project/stage-project');
const { listAssets, applyAssetOperations } = require('../src/project/project-assets');
const { validateWorkspace } = require('../src/project/workspace-project');

test('creates named scenes and actors, compiles separate scripts and valid placeholder PNG', () => {
  const sources = { 'a.js': 'let score = 0; onStart(() => { score = 1; });', 'b.js': 'let score = 0; onStart(() => { score += 2; });' };
  const p = createStageProject({ version: 1, name: 'Demo', scenes: [{ name: 'Main', actors: [{ name: 'Player', file: 'a.js' }, { name: 'Item', file: 'b.js' }] }] }, file => sources[file]);
  const summary = listAssets(p);
  assert.deepEqual(summary.scenes[0].actors.map(a => a.name), ['Player', 'Item']);
  assert.equal(Object.values(p.variables).filter(v => v.name === 'score').length, 1);
  for (const actor of Object.values(p.theatre.actors)) assert.ok(Object.keys(actor.block_data_json.blocks).length);
  const actor = Object.values(p.theatre.actors)[0], style = p.theatre.styles[actor.current_style_id];
  assert.doesNotThrow(() => applyAssetOperations(p, [{ type: 'replaceStyleImage', kind: 'actors', entityId: actor.id, styleId: style.id, dataUrl: style.url }]));
  assert.deepEqual(p.theatre.timer, {});
});

test('rejects duplicate names, unsupported configuration and failed source compilation', () => {
  const scene = actors => ({ version: 1, scenes: [{ name: 'Main', actors }] });
  assert.throws(() => createStageProject(scene([{ name: 'A' }, { name: 'A' }]), () => ''), /Duplicate actor/);
  assert.throws(() => createStageProject(scene([{ name: 'A', unknown: 1 }]), () => ''), /Unsupported actor property/);
  assert.throws(() => createStageProject(scene([{ name: 'A', file: 'bad.js' }]), () => 'onStart(() => { while (true) {} });'), /bad.js/);
});

test('work config initializes global and local data, monitors, actor properties and image', () => {
  const config = { version: 1, size: { width: 800, height: 600 }, variables: [
    { name: 'score', value: 4, visible: true, theme: 'score', position: { x: 10, y: 20 } },
    { id: 'items-id', name: 'items', type: 'list', value: [1, 'x'] }
  ], scenes: [{ name: 'Main', actors: [{ name: 'Player', file: 'actor.js', x: 12, y: -5, scale: 50, visible: false,
    variables: [{ name: 'health', value: 9 }], image: 'sprite.png' }] }] };
  const image = fs.readFileSync(path.join(__dirname, '../fixtures/feature-showcase/assets/snake.png'));
  const p = createStageProject(config, () => 'onStart(() => { health = score; appendList("items-id", 7); });', () => image);
  const actor = Object.values(p.theatre.actors)[0];
  const score = Object.values(p.variables).find(v => v.name === 'score');
  const health = Object.values(p.variables).find(v => v.name === 'health');
  assert.deepEqual(p.size, { width: 800, height: 600 });
  assert.deepEqual([actor.x, actor.y, actor.scale, actor.visible], [12, -5, 50, false]);
  assert.equal(health.current_entity, actor.id);
  assert.equal(health.is_global, false);
  assert.deepEqual([score.value, score.visible, score.theme, score.position], [4, true, 'score', { x: 10, y: 20 }]);
  assert.deepEqual(p.variables['items-id'].value, [1, 'x']);
  assert.equal(p.theatre.styles[actor.current_style_id].url, `data:image/png;base64,${image.toString('base64')}`);
  assert.ok(Object.values(actor.block_data_json.blocks).some(b => b.type === 'lists_append'));
  assert.throws(() => createStageProject({ ...config, size: { width: 0 } }, () => '', () => image), /Invalid size.width/);
  assert.throws(() => createStageProject({ ...config, variables: [{ name: 'x', type: 'list', value: 1 }] }, () => '', () => image), /Invalid value/);
  assert.throws(() => createStageProject({ ...config, variables: [{ id: 'same', name: 'x' }, { id: 'same', name: 'y' }] }, () => '', () => image), /Duplicate variable id/);
  assert.throws(() => createStageProject(config, () => '', () => Buffer.from('not png')), /PNG/);
});

test('CLI creates new output and does not overwrite existing files or publish failed builds', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stage-project-'));
  try {
    const config = path.join(dir, 'stage.json'), output = path.join(dir, 'out.bcm4');
    fs.writeFileSync(config, JSON.stringify({ version: 1, scenes: [{ name: 'Main', actors: [{ name: 'Player', file: 'a.js' }] }] }));
    fs.writeFileSync(path.join(dir, 'a.js'), 'onStart(() => {});');
    const run = () => spawnSync(process.execPath, [path.join(__dirname, '../src/cli/work-project-cli.js'), config, output], { encoding: 'utf8' });
    assert.equal(run().status, 0);
    const contents = fs.readFileSync(output, 'utf8');
    assert.notEqual(run().status, 0);
    assert.equal(fs.readFileSync(output, 'utf8'), contents);
    const failed = path.join(dir, 'failed.bcm4');
    fs.writeFileSync(path.join(dir, 'a.js'), 'onStart(() => { while (true) {} });');
    assert.notEqual(spawnSync(process.execPath, [path.join(__dirname, '../src/cli/work-project-cli.js'), config, failed]).status, 0);
    assert.equal(fs.existsSync(failed), false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('CLI initializes a project tree and builds the generated sources', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kitten-init-'));
  try {
    const project = path.join(dir, 'MyProject');
    const cli = path.join(__dirname, '../src/cli/work-project-cli.js');
    const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
    assert.equal(run('init', project).status, 0);
    for (const file of ['work.json', 'actors/player.kitten.js', 'scenes/main.kitten.js', 'assets', 'output']) assert.ok(fs.existsSync(path.join(project, file)));
    const source = fs.readFileSync(path.join(project, 'actors/player.kitten.js'), 'utf8');
    assert.notEqual(run('init', project).status, 0);
    assert.equal(fs.readFileSync(path.join(project, 'actors/player.kitten.js'), 'utf8'), source);
    const workPath = path.join(project, 'work.json');
    const work = JSON.parse(fs.readFileSync(workPath, 'utf8'));
    work.scenes[0].actors.push({ name: 'Item', file: 'actors/item.kitten.js' });
    fs.writeFileSync(workPath, JSON.stringify(work));
    fs.writeFileSync(path.join(project, 'actors/player.kitten.js'), 'class Counter { value = 0; add(n) { this.value += n; } } onStart(() => { let a = new Counter(); let b = a; b.add(5); score = a.value; });');
    fs.writeFileSync(path.join(project, 'actors/item.kitten.js'), 'onStart(() => { changeX(2); });');
    const output = path.join(project, 'output', 'work.bcm4');
    const build = run('build', workPath, output);
    assert.equal(build.status, 0, build.stderr);
    const built = JSON.parse(fs.readFileSync(output, 'utf8'));
    assert.deepEqual(listAssets(built).scenes[0].actors.map(a => a.name), ['Player', 'Item']);
    const actors = Object.values(built.theatre.actors);
    for (const actor of actors) validateWorkspace(actor.block_data_json);
    assert.ok(Object.values(actors[0].block_data_json.blocks).some(b => b.type === 'lists_replace'));
    assert.ok(Object.values(actors[1].block_data_json.blocks).some(b => b.type === 'self_change_coordinate'));
    assert.notEqual(run('build', workPath, output).status, 0);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('workflow example compiles OOP and independent actor scripts to valid workspaces', () => {
  const { compileWorkFile } = require('../src/project/work-project');
  const project = compileWorkFile(path.join(__dirname, '../fixtures/workflow-example/work.json'));
  const actors = Object.values(project.theatre.actors);
  assert.deepEqual(actors.map(actor => actor.name), ['Player', 'Item']);
  for (const actor of actors) validateWorkspace(actor.block_data_json);
  assert.ok(Object.values(actors[0].block_data_json.blocks).some(b => b.type === 'lists_replace'));
  assert.ok(Object.values(actors[1].block_data_json.blocks).some(b => b.type === 'variables_set'));
  assert.equal(Object.values(project.variables).filter(v => v.name === 'score').length, 1);
});
