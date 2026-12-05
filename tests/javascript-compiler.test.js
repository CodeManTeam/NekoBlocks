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
test('else-if chains compile into nested native branches', () => {
  const source = `let score = 0;
onStart(() => { if (score < 1) { score = 1; } else if (score < 2) { score = 2; } else { score = 3; } });`;
  const program = parseJavaScript(source, template(), 'actors', 'cat');
  const branch = program.entities[0].scripts[0].body[0];
  assert.equal(branch.else[0].type, 'if');
  assert.equal(branch.else[0].else[0].value.value, 3);
  const blocks = Object.values(compileSource(template(), program, { scoped: true }).theatre.actors.cat.block_data_json.blocks);
  assert.equal(blocks.filter(b => b.type === 'controls_if').length, 2);
  assert.throws(() => parseJavaScript('onStart(() => { if (1 < 2) { } else if (2 < 3) changeX(1); });', template(), 'actors', 'cat'), /If branches must use braces/);
});
test('unary minus of numeric expressions generates arithmetic blocks', () => {
  const source = 'let score = 2; onStart(() => { score = -(score + 3); changeX(-score); });';
  const out = compileJavaScript(template(), 'actors', 'cat', source);
  const blocks = Object.values(out.theatre.actors.cat.block_data_json.blocks);
  assert.ok(blocks.filter(b => b.type === 'math_arithmetic' && b.fields.OP === 'MULTIPLY').length >= 2);
  assert.throws(() => parseJavaScript('onStart(() => { changeX(-"cat"); });', template(), 'actors', 'cat'), /Unary minus requires a numeric value/);
});

test('JavaScript remainder operator compiles to the native modulo block', () => {
  const out = compileJavaScript(template(), 'actors', 'cat', 'let score = 0; onStart(() => { score = (score + 11) % 4; });');
  assert.ok(Object.values(out.theatre.actors.cat.block_data_json.blocks).some(block => block.type === 'math_modulo'));
});
test('JavaScript remainder assignment compiles as a modulo expression and write', () => {
  const out = compileJavaScript(template(), 'actors', 'cat', 'let score = 11; onStart(() => { score %= 4; });');
  const types = Object.values(out.theatre.actors.cat.block_data_json.blocks).map(block => block.type);
  assert.ok(types.includes('math_modulo'));
  assert.ok(types.includes('variables_set'));
});
test('Math.abs and Math.sqrt compile to native unary math blocks', () => {
  const out = compileJavaScript(template(), 'actors', 'cat', 'let score = 0; onStart(() => { score = Math.abs(-2) + Math.sqrt(9); });');
  const blocks = Object.values(out.theatre.actors.cat.block_data_json.blocks);
  assert.ok(blocks.some(block => block.type === 'math_single' && block.fields.OP === 'ABS'));
  assert.ok(blocks.some(block => block.type === 'math_single' && block.fields.OP === 'ROOT'));
});
test('Math calls reject shadowed names and optional calls', () => {
  const parseCode = source => parseJavaScript(source, template(), 'actors', 'cat');
  assert.throws(() => parseCode('let Math = 1; let x = 0; onStart(() => { x = Math.abs(2); });'), /Math is shadowed/);
  assert.throws(() => parseCode('function f(Math) { changeX(Math.abs(2)); }'), /Math is shadowed/);
  assert.throws(() => parseCode('let x = 0; onStart(() => { x = Math.abs?.(2); });'), /Unsupported expression|Optional Math/);
  const p = template();
  p.variables.math = { id: 'math', name: 'Math', type: 'any', is_global: true, value: 0 };
  assert.throws(() => parseJavaScript('let x = 0; onStart(() => { x = Math.abs(2); });', p, 'actors', 'cat'), /Math is shadowed/);
});
test('standalone scalar updates generate increment and decrement blocks', () => {
  const source = 'let score = 0; onStart(() => { score++; ++score; score--; --score; });';
  const program = parseJavaScript(source, template(), 'actors', 'cat');
  assert.deepEqual(program.entities[0].scripts[0].body.map(node => node.value.value), [1, 1, -1, -1]);
  const blocks = Object.values(compileSource(template(), program, { scoped: true }).theatre.actors.cat.block_data_json.blocks);
  assert.equal(blocks.filter(block => block.type === 'change_variable').length, 4);
  assert.throws(() => parseJavaScript('function f(x) { x++; } onStart(() => {});', template(), 'actors', 'cat'), /Function parameters cannot be assigned/);
  assert.throws(() => parseJavaScript('onStart(() => { missing++; });', template(), 'actors', 'cat'), /Unknown variable missing/);
  assert.throws(() => parseJavaScript('let x = 0; onStart(() => { changeX(x++); });', template(), 'actors', 'cat'), /Unsupported expression/);
});
test('numeric compound assignments retain the target and arithmetic order', () => {
  const input = template();
  input.variables.local = { id: 'local', name: 'health', type: 'any', is_global: false, current_entity: 'cat', value: 10 };
  const program = parseJavaScript('onStart(() => { health -= 2; health *= 3; health /= 4; });', input, 'actors', 'cat');
  const body = program.entities[0].scripts[0].body;
  assert.deepEqual(body.map(node => node.value.operator), ['MINUS', 'MULTIPLY', 'DIVIDE']);
  assert.ok(body.every(node => node.type === 'set' && node.variableId === 'local' && node.value.left.variableId === 'local'));
  const blocks = Object.values(compileSource(input, program, { scoped: true }).theatre.actors.cat.block_data_json.blocks);
  assert.equal(blocks.filter(block => block.type === 'variables_set').length, 3);
  assert.equal(blocks.filter(block => block.type === 'math_arithmetic').length, 3);
  assert.throws(() => parseJavaScript('function f(x) { x -= 1; } onStart(() => {});', template(), 'actors', 'cat'), /Function parameters cannot be assigned/);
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

test('string declaration diagnostic explains work.json alternative', () => {
  assert.throws(() => parseJavaScript("let guess = ''; onStart(() => {});",template(),'actors','cat'), /1:5:.*work\.json.*remove this let/);
});
