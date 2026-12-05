const test = require('node:test');
const assert = require('node:assert/strict');
const { createView } = require('../src/project/workspace-view');

test('renders statement and expression connections without dropping unknown blocks', () => {
  const workspace = {
    blocks: {
      a: { id: 'a', type: 'future_event', parent_id: null, fields: { name: 'hello' } },
      b: { id: 'b', type: 'future_action', parent_id: 'a', mutation: '<mutation/>' },
      c: { id: 'c', type: 'math_number', parent_id: 'b', is_shadow: true, fields: { NUM: '3' } }
    },
    connections: { a: { b: { type: 'next' } }, b: { c: { type: 'input', input_type: 'value', input_name: 'VALUE' } }, c: {} },
    comments: {}
  };
  const view = createView(workspace);
  assert.equal(view.blockCount, 3);
  assert.equal(view.roots[0].next.type, 'future_action');
  assert.equal(view.roots[0].next.mutation, '<mutation/>');
  assert.equal(view.roots[0].next.inputs.VALUE.block.fields.NUM, '3');
});
