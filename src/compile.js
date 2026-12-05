const acorn = require('acorn');
const { randomUUID } = require('node:crypto');

function fail(node, message) {
  throw new Error(`${node.loc.start.line}:${node.loc.start.column + 1}: ${message}`);
}

function number(node) {
  if (node?.type === 'Literal' && Number.isSafeInteger(node.value)) return node.value;
  if (node?.type === 'UnaryExpression' && node.operator === '-' && node.argument.type === 'Literal' && Number.isSafeInteger(node.argument.value)) return -node.argument.value;
  fail(node, 'Expected a safe integer literal');
}

function parse(source) {
  const ast = acorn.parse(source, { ecmaVersion: 2022, locations: true });
  if (ast.body.length !== 1) fail(ast, 'Expected exactly one onStart callback');
  const expression = ast.body[0].expression;
  if (ast.body[0].type !== 'ExpressionStatement' || expression?.type !== 'CallExpression' || expression.callee.type !== 'Identifier' || expression.callee.name !== 'onStart' || expression.arguments.length !== 1) fail(ast.body[0], 'Expected onStart(() => { ... })');
  const callback = expression.arguments[0];
  if (callback.type !== 'ArrowFunctionExpression' || callback.async || callback.params.length || callback.body.type !== 'BlockStatement') fail(callback, 'Expected a synchronous callback without parameters');
  function statements(body) { return body.map(statement => {
    const call = statement.expression;
    if (statement.type !== 'ExpressionStatement' || call?.type !== 'CallExpression' || call.callee.type !== 'Identifier') fail(statement, 'Expected a supported function call');
    if (call.callee.name === 'repeat' && call.arguments.length === 2) {
      const count = number(call.arguments[0]);
      if (count < 1) fail(call.arguments[0], 'Repeat count must be at least 1');
      const body = call.arguments[1];
      if (body.type !== 'ArrowFunctionExpression' || body.async || body.params.length || body.body.type !== 'BlockStatement') fail(body, 'Expected a synchronous repeat callback without parameters');
      return { type: 'repeat', count, body: statements(body.body.body) };
    }
    if (!['changeX', 'changeY'].includes(call.callee.name) || call.arguments.length !== 1) fail(statement, 'Only changeX(number), changeY(number), and repeat(count, callback) are supported');
    return { type: 'change', axis: call.callee.name === 'changeX' ? 'x' : 'y', value: number(call.arguments[0]) };
  }); }
  return statements(callback.body.body);
}

function findBlock(project, type) {
  for (const actor of Object.values(project.theatre?.actors || {})) {
    const block = Object.values(actor.block_data_json?.blocks || {}).find(item => item.type === type);
    if (block) return block;
  }
  throw new Error(`Template is missing a ${type} block`);
}

function compile(project, actorId, source) {
  const statements = parse(source);
  const actor = project.theatre?.actors?.[actorId];
  if (!actor?.block_data_json) throw new Error(`Actor not found or has no block workspace: ${actorId}`);
  const templates = Object.fromEntries(['start_on_click', 'self_change_coordinate', 'math_number'].map(type => [type, findBlock(project, type)]));
  const output = structuredClone(project);
  const workspace = { blocks: {}, connections: {}, comments: {} };
  const add = (type, parent) => {
    const block = type === 'repeat_n_times' ? { type, comment: null, is_shadow: false, collapsed: false, disabled: false, deletable: true, movable: true, editable: true, visible: 'visible', fields: {}, field_constraints: {}, field_extra_attr: {}, mutation: '', is_output: false } : structuredClone(templates[type]);
    block.id = randomUUID();
    block.parent_id = parent;
    block.location = parent ? [0, 0] : [40, 40];
    block.shadows = {};
    workspace.blocks[block.id] = block;
    workspace.connections[block.id] = {};
    return block;
  };
  const start = add('start_on_click', null);
  function addNumber(parent, input, value, constraints) {
    const literal = add('math_number', parent.id);
    literal.fields = { NUM: String(value) };
    literal.field_constraints = { NUM: constraints === '1,Infinity,1,' ? { min: 1, max: null, precision: 1, mod: null } : { min: null, max: null, precision: 0, mod: null } };
    parent.shadows[input] = `<shadow type="math_number" id="${literal.id}" visible="visible"><field constraints="${constraints}" name="NUM">${value}</field></shadow>`;
    workspace.connections[parent.id][literal.id] = { type: 'input', input_type: 'value', input_name: input };
  }
  function addStatements(items, parent, firstConnection) {
    let previous = parent;
    for (const statement of items) {
      const action = add(statement.type === 'repeat' ? 'repeat_n_times' : 'self_change_coordinate', previous.id);
      workspace.connections[previous.id][action.id] = previous === parent ? firstConnection : { type: 'next' };
      if (statement.type === 'repeat') {
        action.shadows.DO = '';
        addNumber(action, 'times', statement.count, '1,Infinity,1,');
        addStatements(statement.body, action, { type: 'input', input_type: 'statement', input_name: 'DO' });
      } else {
        action.fields = { increase: 'increase', coordinary: statement.axis };
        addNumber(action, 'value', statement.value, '-Infinity,Infinity,0,');
      }
      previous = action;
    }
  }
  addStatements(statements, start, { type: 'next' });
  output.theatre.actors[actorId].block_data_json = workspace;
  return output;
}

module.exports = { compile, parse };
