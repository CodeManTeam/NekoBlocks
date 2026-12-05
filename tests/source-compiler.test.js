const test = require('node:test');
const assert = require('node:assert/strict');
const { compileSource } = require('../src/compiler/source-compiler');

function template() {
  return { variables: {}, variable_order: [], broadcasts: { scene: [] }, theatre: { actors: { actor: { scene: 'scene', block_data_json: { blocks: {}, connections: {}, comments: {} } } }, scenes: { scene: { block_data_json: { blocks: {}, connections: {}, comments: {} } } } } };
}

function sourceFor(body, variables = [{ name: 'score', global: true, initial: 0 }]) {
  return { version: 1, variables, entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body }] }] };
}

test('compiles variables and arithmetic expressions into editable blocks', () => {
  const result = compileSource(template(), sourceFor([{ type: 'set', name: 'score', value: { type: 'binary', operator: 'ADD', left: { type: 'number', value: 2 }, right: { type: 'number', value: 3 } } }, { type: 'change', name: 'score', value: { type: 'number', value: 1 } }]));
  const workspace = result.theatre.actors.actor.block_data_json;
  const blocks = Object.values(workspace.blocks);
  const types = Object.values(workspace.blocks).map(block => block.type);
  assert.deepEqual(types.filter(type => type === 'start_on_click'), ['start_on_click']);
  assert.equal(types.filter(type => type === 'math_arithmetic').length, 1);
  assert.ok(Object.values(workspace.blocks).some(block => block.type === 'math_arithmetic' && block.fields.OP === 'ADD'));
  assert.equal(Object.values(workspace.blocks).find(block => block.type === 'math_arithmetic').is_output, null);
  assert.equal(result.variables[Object.keys(result.variables)[0]].name, 'score');
  assert.ok(types.includes('variables_set'));
  assert.ok(types.includes('change_variable'));
  const variableId = Object.keys(result.variables)[0];
  const setter = blocks.find(block => block.type === 'variables_set');
  assert.equal(setter.fields.VAR, variableId);
  const setterValueId = Object.keys(workspace.connections[setter.id]).find(id => workspace.connections[setter.id][id].input_name === 'VALUE');
  assert.equal(workspace.blocks[setterValueId].type, 'math_arithmetic');
  const arithmetic = workspace.blocks[setterValueId];
  assert.equal(arithmetic.fields.OP, 'ADD');
  const operands = Object.entries(workspace.connections[arithmetic.id]).map(([id, connection]) => [connection.input_name, workspace.blocks[id].fields.NUM]);
  assert.deepEqual(operands.sort(), [['A', '2'], ['B', '3']]);
  for (const [child, connection] of Object.entries(workspace.connections[arithmetic.id])) {
    assert.ok(arithmetic.shadows[connection.input_name].includes(`id="${child}"`));
    assert.ok(arithmetic.shadows[connection.input_name].includes(`>${workspace.blocks[child].fields.NUM}</field>`));
  }
  const increment = blocks.find(block => block.type === 'change_variable');
  assert.equal(increment.fields.valname, variableId);
  assert.ok(Object.values(workspace.connections[increment.id]).some(connection => connection.input_name === 'n'));
});

test('rejects unknown variables and unsupported events', () => {
  assert.throws(() => compileSource(template(), { version: 1, variables: [], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [{ type: 'change', name: 'missing', value: { type: 'number', value: 1 } }] }] }] }), /Unknown variable missing/);
  assert.throws(() => compileSource(template(), { version: 1, variables: [], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'click', body: [] }] }] }), /Unsupported event click/);
});

test('resolves variable reads and validates operator symbols', () => {
  const result = compileSource(template(), { version: 1, variables: [{ name: 'score', global: true }], entities: [{ kind: 'actors', id: 'actor', scripts: [{ event: 'start', body: [{ type: 'set', name: 'score', value: { type: 'binary', operator: '+', left: { type: 'variable', name: 'score' }, right: { type: 'number', value: 1 } } }] }] }] });
  const blocks = Object.values(result.theatre.actors.actor.block_data_json.blocks);
  assert.ok(blocks.some(block => block.type === 'variables_get' && block.fields.VAR === Object.keys(result.variables)[0]));
  assert.throws(() => compileSource(template(), sourceFor([{ type: 'set', name: 'x', value: { type: 'binary', operator: '?', left: { type: 'number', value: 1 }, right: { type: 'number', value: 2 } } }], [])), /Unknown variable x/);
});

test('accepts only verified arithmetic operations with connected operands', () => {
  for (const [operator, symbol] of [['ADD', '+'], ['MINUS', '-'], ['MULTIPLY', '*'], ['DIVIDE', '/']]) {
    const result = compileSource(template(), sourceFor([{ type: 'set', name: 'score', value: { type: 'binary', operator, left: { type: 'number', value: 8 }, right: { type: 'number', value: 2 } } }]));
    const workspace = result.theatre.actors.actor.block_data_json;
    const block = Object.values(workspace.blocks).find(item => item.type === 'math_arithmetic');
    assert.equal(block.fields.OP, operator);
    const connected = Object.entries(workspace.connections[block.id]).map(([id, connection]) => [connection.input_name, workspace.blocks[id].fields.NUM]);
    assert.deepEqual(connected.sort(), [['A', '8'], ['B', '2']]);
    const bySymbol = compileSource(template(), sourceFor([{ type: 'set', name: 'score', value: { type: 'binary', operator: symbol, left: { type: 'number', value: 8 }, right: { type: 'number', value: 2 } } }]));
    assert.equal(Object.values(bySymbol.theatre.actors.actor.block_data_json.blocks).find(item => item.type === 'math_arithmetic').fields.OP, operator);
  }
  for (const operator of ['MODULO', '%']) {
    assert.throws(() => compileSource(template(), sourceFor([{ type: 'set', name: 'score', value: { type: 'binary', operator, left: { type: 'number', value: 2 }, right: { type: 'number', value: 3 } } }])), /Unsupported expression/);
  }
});

test('rejects unsupported local variable schema and conflicting or invalid definitions', () => {
  assert.throws(() => compileSource(template(), sourceFor([], [{ name: 'local', global: false, entityId: 'actor' }])), /Local variables require scoped mode/);
  assert.throws(() => compileSource(template(), sourceFor([], [{ id: 42, name: 'score', global: true }])), /id must be/);
  assert.throws(() => compileSource(template(), sourceFor([], [{ name: 'score', global: true, initial: [] }])), /JSON scalar/);
  assert.throws(() => compileSource(template(), sourceFor([], [{ name: 'score', global: true }, { name: 'score', global: true }])), /Duplicate variable name/);
  const project = template();
  project.variables.existing = { id: 'existing', name: 'score', is_global: true };
  assert.throws(() => compileSource(project, sourceFor([])), /Duplicate variable name/);
  assert.throws(() => compileSource(project, sourceFor([], [{ id: 'existing', name: 'other', global: true }])), /Duplicate variable id/);
});

test('requires declarations for every scripted template entity', () => {
  const project = template();
  project.theatre.actors.other = { block_data_json: { blocks: { block: { id: 'block', parent_id: null } }, connections: { block: {} }, comments: {} } };
  assert.throws(() => compileSource(project, sourceFor([])), /must declare scripted template entity actors\/other/);
});

test('new variable monitor default position follows template stage size', () => {
  const p = template(); p.size = { width: 620, height: 900 };
  const result = compileSource(p, sourceFor([]));
  assert.deepEqual(Object.values(result.variables)[0].position, { x: -300, y: 390 });
});
