const test = require('node:test');
const assert = require('node:assert/strict');
const { compile, parse } = require('../src/compiler/compile');

function template() {
  const blocks = Object.fromEntries(['start_on_click', 'self_change_coordinate', 'math_number'].map(type => [type, { type, fields: {}, shadows: {}, field_constraints: {}, field_extra_attr: {} }]));
  return { theatre: { actors: { actor: { block_data_json: { blocks, connections: {}, comments: {} } } } } };
}

test('compiles an ordered chain and preserves the original project', () => {
  const input = template();
  const result = compile(input, 'actor', 'onStart(() => { changeX(10); changeY(-2); });');
  const workspace = result.theatre.actors.actor.block_data_json;
  const start = Object.values(workspace.blocks).find(b => b.type === 'start_on_click');
  const first = Object.keys(workspace.connections[start.id])[0];
  const second = Object.keys(workspace.connections[first]).find(id => workspace.connections[first][id].type === 'next');
  assert.equal(workspace.blocks[first].fields.coordinary, 'x');
  assert.equal(workspace.blocks[second].fields.coordinary, 'y');
  const value = Object.keys(workspace.connections[second]).find(id => workspace.connections[second][id].input_name === 'value');
  assert.equal(workspace.blocks[value].fields.NUM, '-2');
  assert.equal(workspace.blocks[second].parent_id, first);
  assert.equal(Object.keys(input.theatre.actors.actor.block_data_json.blocks).length, 3);
});

test('rejects unsupported syntax with a location', () => {
  assert.throws(() => parse('onStart(() => { move(10); });'), /1:.*Only changeX/);
  assert.throws(() => parse('onStart(async () => {});'), /synchronous/);
  assert.throws(() => parse('onStart(() => { changeX(1 + 2); });'), /integer literal/);
  assert.throws(() => parse('onStart(() => { changeX(0.5); });'), /integer literal/);
});

test('connects nested repeat bodies and subsequent statements', () => {
  const w = compile(template(), 'actor', 'onStart(() => { repeat(3, () => { repeat(2, () => { changeX(4); }); changeY(1); }); changeX(5); });').theatre.actors.actor.block_data_json;
  const blocks = Object.values(w.blocks);
  const outer = blocks.find(b => b.type === 'repeat_n_times' && w.blocks[b.parent_id].type === 'start_on_click');
  const innerId = Object.keys(w.connections[outer.id]).find(id => w.connections[outer.id][id].input_name === 'DO');
  assert.equal(w.blocks[innerId].type, 'repeat_n_times');
  assert.ok(Object.values(w.connections[innerId]).some(c => c.type === 'next'));
  assert.ok(Object.values(w.connections[outer.id]).some(c => c.type === 'next'));
  assert.throws(() => parse('onStart(() => { repeat(0, () => {}); });'), /at least 1/);
});
