const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { compileJavaScriptProject } = require('../src/compiler/javascript-project');
const { decompileEntity } = require('../src/compiler/source-decompiler');

test('snake demo connects shared lists, random food and terminal collision logic', () => {
  const workspace = () => ({ blocks: {}, connections: {}, comments: {} });
  const actor = id => ({ id, scene: 'scene', block_data_json: workspace() });
  const template = { variables: {
    'snake-demo-xs': { id: 'snake-demo-xs', name: '蛇身X', is_global: true, type: 'list', value: [] },
    'snake-demo-ys': { id: 'snake-demo-ys', name: '蛇身Y', is_global: true, type: 'list', value: [] },
    'snake-demo-score': { id: 'snake-demo-score', name: '得分演示', is_global: true, type: 'any', value: 0 },
    'snake-demo-ended': { id: 'snake-demo-ended', name: '游戏结束', is_global: true, type: 'any', value: 0 }
  }, variable_order: ['snake-demo-xs', 'snake-demo-ys', 'snake-demo-score', 'snake-demo-ended'], broadcasts: { scene: [] }, theatre: { actors: { snake: actor('snake'), food: actor('food') }, scenes: { scene: { block_data_json: workspace() } } } };
  const dir = path.join(__dirname, '../fixtures/snake-demo');
  const result = compileJavaScriptProject(template, [
    { kind: 'actors', id: 'snake', source: fs.readFileSync(path.join(dir, 'snake.js'), 'utf8') },
    { kind: 'actors', id: 'food', source: fs.readFileSync(path.join(dir, 'food.js'), 'utf8') }
  ]);
  const snake = decompileEntity(result, 'actors', 'snake').entities[0].scripts[0];
  const food = decompileEntity(result, 'actors', 'food').entities[0].scripts;
  const loop = snake.body.find(node => node.type === 'forever');
  assert.deepEqual(snake.body.filter(node => node.type === 'showVariable').map(node => node.variableId || node.name), ['得分演示', '游戏结束']);
  assert.ok(loop.body.some(node => node.type === 'insertList' && node.name === '蛇身X'));
  const walk = (x, found = []) => { if (x && typeof x === 'object') { if (x.type) found.push(x.type); for (const v of Object.values(x)) walk(v, found); } return found; };
  for (const type of ['random', 'broadcastAndWait', 'stop', 'listValue', 'deleteList', 'repeat']) assert.ok(walk(loop).includes(type));
  const stopScopes = [];
  const collectStops = x => { if (x && typeof x === 'object') { if (x.type === 'stop') stopScopes.push(x.scope); for (const v of Object.values(x)) collectStops(v); } };
  collectStops(loop);
  assert.deepEqual(stopScopes, ['1']);
  assert.deepEqual(food.map(script => script.message), ['演示显示食物', '演示游戏结束']);
  assert.deepEqual(result.broadcasts.scene, ['演示显示食物', '演示游戏结束']);
});

test('runtime check creates separate scripts to test current-script stop and list reset', () => {
  const workspace = { blocks: {}, connections: {}, comments: {} };
  const variables = { 'check-list': { id: 'check-list', name: '验证列表', is_global: true, type: 'list', value: [11, 22] } };
  for (let i = 0; i < 5; i++) variables[`check-${i}`] = { id: `check-${i}`, name: `v${i}`, is_global: true, type: 'any', value: 0 };
  const template = { variables, variable_order: Object.keys(variables), broadcasts: { scene: [] }, theatre: { actors: { actor: { scene: 'scene', block_data_json: workspace } }, scenes: { scene: { block_data_json: workspace } } } };
  const code = fs.readFileSync(path.join(__dirname, '../fixtures/runtime-check/check.js'), 'utf8');
  const result = compileJavaScriptProject(template, [{ kind: 'actors', id: 'actor', source: code }]);
  const scripts = decompileEntity(result, 'actors', 'actor').entities[0].scripts;
  assert.equal(scripts.length, 2);
  assert.equal(scripts[0].body.at(-2).then[0].scope, '1');
  assert.equal(scripts[0].body.at(-1).value.value, 123);
  assert.equal(scripts[1].body[0].type, 'wait');
  assert.equal(scripts[1].body[1].value.value, 99);
  assert.ok(scripts[0].body.some(item => item.type === 'deleteList' && item.mode === 'all'));
});

test('keyboard check samples Up and W separately and records a latched direction', () => {
  const workspace = { blocks: {}, connections: {}, comments: {} };
  const variables = {};
  for (let i = 0; i < 5; i++) variables[`keyboard-check-${i}`] = { id: `keyboard-check-${i}`, name: `key${i}`, is_global: true, type: 'any', value: 0 };
  const template = { variables, variable_order: Object.keys(variables), broadcasts: { scene: [] }, theatre: { actors: { actor: { scene: 'scene', block_data_json: workspace } }, scenes: { scene: { block_data_json: workspace } } } };
  const code = fs.readFileSync(path.join(__dirname, '../fixtures/keyboard-check/check.js'), 'utf8');
  const result = compileJavaScriptProject(template, [{ kind: 'actors', id: 'actor', source: code }]);
  const blocks = Object.values(result.theatre.actors.actor.block_data_json.blocks);
  assert.deepEqual(blocks.filter(block => block.type === 'check_key').map(block => block.fields.key).sort(), ['38', '87']);
  assert.ok(blocks.some(block => block.type === 'repeat_forever'));
  assert.ok(blocks.some(block => block.type === 'change_variable' && block.fields.valname === 'keyboard-check-4'));
});
