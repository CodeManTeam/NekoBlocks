const test = require('node:test');
const assert = require('node:assert/strict');
const { parseJavaScript: parse } = require('../src/compiler/javascript-source');
const { compileSource } = require('../src/compiler/source-compiler');
const parseJavaScript = (source, project, kind, id) => parse(project, kind, id, source);
const compileJavaScript = (project, kind, id, source) => compileSource(project, parse(project, kind, id, source), { scoped: true });
const template = () => ({ variables: {}, variable_order: [], broadcasts: { scene: [] }, theatre: { actors: { cat: { scene: 'scene', block_data_json: { blocks: {}, connections: {}, comments: {} } }, other: { block_data_json: { blocks: { kept: { id: 'kept' } }, connections: {}, comments: {} } } }, scenes: { scene: { block_data_json: { blocks: {}, connections: {}, comments: {} } } } } });
test('compiles JavaScript events, variables and control flow to a scoped workspace', () => {
  const input = template();
  const out = compileJavaScript(input, 'actors', 'cat', `let score = 0;
onStart(() => { repeatTimes(3, () => { score += 1; changeX(score * 2); }); if (score > 1) { penDown(); } else { penUp(); } });
onMessage("go", () => { wait(1); });`);
  const types = Object.values(out.theatre.actors.cat.block_data_json.blocks).map(b => b.type);
  for (const type of ['start_on_click', 'repeat_n_times', 'change_variable', 'self_change_coordinate', 'math_arithmetic', 'controls_if', 'logic_compare', 'self_listen', 'wait']) assert.ok(types.includes(type), type);
  assert.deepEqual(out.theatre.actors.other, input.theatre.actors.other);
  assert.deepEqual(input.variables, {});
});
test('matches existing variables and refuses changed initial values', () => {
  const input = template(); input.variables.v = { id: 'v', name: 'score', is_global: true, type: 'any', value: 2 };
  const out = compileJavaScript(input, 'actors', 'cat', 'let score = 2; onStart(() => { score = score + 1; });');
  assert.equal(Object.keys(out.variables).length, 1);
  assert.throws(() => compileJavaScript(input, 'actors', 'cat', 'let score = 0; onStart(() => {});'), /initial value differs/);
});
test('reports unsupported and invalid syntax with source positions', () => {
  assert.throws(() => parseJavaScript('onStart(() => { while (true) {} });', template(), 'actors', 'cat', 'game.js'), /1:17: Unsupported statement/);
  assert.throws(() => parseJavaScript('onStart(() => { changeX(missing); });', template(), 'actors', 'cat'), /Unknown variable missing/);
  assert.throws(() => parseJavaScript('onStart(() => { changeX(1); ', template(), 'actors', 'cat'), /1:/);
  assert.throws(() => parseJavaScript('let score: number = 0; onStart(() => {});', template(), 'actors', 'cat'), /1:/);
  assert.throws(() => parseJavaScript('onStart(async () => {});', template(), 'actors', 'cat'), /Expected/);
  assert.throws(() => parseJavaScript('let changeX = 1; onStart(() => { changeX(3); });', template(), 'actors', 'cat'), /conflicts with an API/);
  assert.throws(() => parseJavaScript('onStart(() => { if (1) {} });', template(), 'actors', 'cat'), /Conditions require a comparison/);
});
