const test = require('node:test');
const assert = require('node:assert/strict');
const { lowerOop } = require('../src/compiler/oop-lowering');
const { parseJavaScript } = require('../src/compiler/javascript-source');
const { compileSource } = require('../src/compiler/source-compiler');
const vm = require('node:vm');

const template = () => ({ variable_order: [], variables: {}, broadcasts: { scene: [] }, theatre: { actors: { actor: { scene: 'scene', block_data_json: { blocks: {}, connections: {}, comments: {} } } }, scenes: { scene: { block_data_json: { blocks: {}, connections: {}, comments: {} } } } } });
const lower = (p, text) => lowerOop(p, 'actors', 'actor', text, parseJavaScript);

function runLowered(program, previous, actions = []) {
  const values = previous || Object.fromEntries(program.variables.map(v => [v.name, structuredClone(v.initial)]));
  const expr = n => {
    if (n.type === 'number') return n.value;
    if (n.type === 'boolValue') return n.option === 'TRUE';
    if (n.type === 'boolNot') return !expr(n.value);
    if (n.type === 'variable') return values[n.name];
    if (n.type === 'listValue') return values[n.name][expr(n.index) - 1];
    if (n.type === 'modulo') return expr(n.left) % expr(n.right);
    if (n.type === 'mathUnary') return n.option === 'ABS' ? Math.abs(expr(n.value)) : Math.sqrt(expr(n.value));
    if (n.type === 'binary') {
      const a = expr(n.left), b = expr(n.right);
      return ({ ADD: () => a + b, MINUS: () => a - b, MULTIPLY: () => a * b, DIVIDE: () => a / b, POWER: () => a ** b })[n.operator]();
    }
    if (n.type === 'compare') {
      const a = expr(n.left), b = expr(n.right);
      return ({ EQ: () => a === b, NEQ: () => a !== b, LT: () => a < b, LTE: () => a <= b, GT: () => a > b, GTE: () => a >= b })[n.operator]();
    }
    throw new Error(`Unexpected expression ${n.type}`);
  };
  const run = nodes => { for (const node of nodes) {
    if (node.type === 'set') values[node.name] = expr(node.value);
    else if (node.type === 'change') values[node.name] += expr(node.value);
    else if (node.type === 'deleteList') values[node.name] = [];
    else if (node.type === 'appendList') values[node.name].push(expr(node.value));
    else if (node.type === 'replaceListItem') values[node.list.name][expr(node.index) - 1] = expr(node.value);
    else if (node.type === 'changeCoordinate') actions.push([node.axis === 'x' ? 'changeX' : 'changeY', expr(node.value)]);
    else if (node.type === 'goForward') actions.push(['moveSteps', expr(node.steps)]);
    else if (node.type === 'moveTo') actions.push(['moveTo', expr(node.x), expr(node.y)]);
    else if (node.type === 'if') run(expr(node.test) ? node.then : (node.else || []));
    else if (node.type === 'repeat') { const count = Math.max(0, Math.ceil(expr(node.times))); for (let i = 0; i < count; i++) run(node.body); }
    else throw new Error(`Unexpected statement ${node.type}`);
  } };
  run(program.entities[0].scripts[0].body);
  return values;
}

test('classes compile multiple instances and aliases to list operations', () => {
  const p = template();
  const source = lower(p, `class Counter {
    value = 0;
    constructor(n) { this.value += n; }
    add(n) { this.value += n; }
  }
  let result = 0;
  onStart(() => {
    let first = new Counter(0);
    let alias = first;
    let second = new Counter(10);
    first.add(3); alias.add(2); second.add(10);
    result = first.value;
  });`);
  assert.equal(source.variables.filter(v => v.kind === 'list').length, 1);
  const body = source.entities[0].scripts[0].body;
  assert.equal(body.filter(x => x.type === 'appendList').length, 2);
  assert.equal(body.filter(x => x.type === 'replaceListItem').length, 7);
  const output = compileSource(p, source, { scoped: true });
  assert.ok(Object.values(output.theatre.actors.actor.block_data_json.blocks).some(b => b.type === 'lists_replace'));
  const again = compileSource(output, lower(output, `class Counter {
    value = 0;
    constructor(n) { this.value += n; }
    add(n) { this.value += n; }
  }
  let result = 0;
  onStart(() => {
    let first = new Counter(0);
    let alias = first;
    let second = new Counter(10);
    first.add(3); alias.add(2); second.add(10);
    result = first.value;
  });`), { scoped: true });
  assert.equal(Object.keys(again.variables).length, Object.keys(output.variables).length);
});

test('public JavaScript compiler invokes OOP lowering', () => {
  const p = template();
  const program = parseJavaScript(p, 'actors', 'actor', 'class Counter { value = 0; add(n) { this.value += n; } }\nlet result = 0;\nonStart(() => { let first = new Counter(); let alias = first; alias.add(5); result = first.value; });');
  assert.equal(program.variables.filter(v => v.kind === 'list').length, 1);
  const output = compileSource(p, program, { scoped: true });
  assert.ok(Object.values(output.theatre.actors.actor.block_data_json.blocks).some(b => b.type === 'lists_replace'));
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'class A extends B {}\nonStart(() => {});'), /1:1:.*inheritance/);
});

test('field increments and decrements in constructors, methods and events preserve aliases', () => {
  const code = `class Counter {
    value = 10;
    constructor() { this.value++; }
    adjust() { ++this.value; this.value--; --this.value; }
  }
  let result = 0;
  onStart(() => {
    let first = new Counter(); let alias = first; let second = new Counter();
    alias.adjust(); first.value++; --second.value;
    result = first.value * 100 + second.value;
  });`;
  const context = vm.createContext({ onStart(fn) { fn(); } });
  const expected = vm.runInContext(`${code}\nresult`, context);
  const program = parseJavaScript(template(), 'actors', 'actor', code);
  assert.equal(runLowered(program).result, expected);
  assert.equal(expected, 1110);
  const work = compileSource(template(), program, { scoped: true }).theatre.actors.actor.block_data_json;
  assert.ok(Object.values(work.blocks).some(block => block.type === 'lists_replace'));
  assert.ok(Object.values(work.blocks).some(block => block.type === 'math_arithmetic'));
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A { x = 0; f() { this["x"]++; } }\nonStart(() => {});'), /Dynamic properties/);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A { x = 0; }\nonStart(() => { let a = new A(); a.missing++; });'), /Unknown field missing/);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A { x = 0; }\nlet result = 0;\nonStart(() => { let a = new A(); result = a.x++; });'), /Unsupported OOP expression/);
});

test('OOP methods and events compile supported Kitten actions with instance values', () => {
  const code = `class Mover {
    distance = 2;
    constructor(n) { this.distance = n; }
    move(offset) { changeX(this.distance + offset); moveTo(this.distance, offset); }
  }
  onStart(() => {
    let first = new Mover(5); let alias = first;
    alias.move(3); moveSteps(first.distance); changeY(2);
  });`;
  const expected = [];
  const context = vm.createContext({ onStart(fn) { fn(); }, changeX: x => expected.push(['changeX', x]), changeY: y => expected.push(['changeY', y]), moveSteps: x => expected.push(['moveSteps', x]), moveTo: (x, y) => expected.push(['moveTo', x, y]) });
  vm.runInContext(code, context);
  const program = parseJavaScript(template(), 'actors', 'actor', code);
  const actual = [];
  runLowered(program, undefined, actual);
  assert.deepEqual(actual, expected);
  assert.deepEqual(actual, [['changeX', 8], ['moveTo', 5, 3], ['moveSteps', 5], ['changeY', 2]]);
  const workspace = compileSource(template(), program, { scoped: true }).theatre.actors.actor.block_data_json;
  const types = Object.values(workspace.blocks).map(block => block.type);
  assert.ok(types.includes('self_change_coordinate'));
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A { x = 1; move() { changeX(); } }\nonStart(() => {});'), /1:27: Wrong argument count for changeX/);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A { x = 1; move(changeX) { changeX(1); } }\nonStart(() => {});'), /Action changeX is shadowed/);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A {}\nonStart(() => { changeX(1); let changeX = new A(); });'), /Object reference conflicts with action changeX/);
  assert.throws(() => parseJavaScript(template(), 'scenes', 'scene', 'class A { x = 1; f() { nextCostume(); } }\nonStart(() => {});'), /nextCostume requires an actor/);
});

test('conditional OOP constructors and methods preserve branch order and aliases', () => {
  const code = `class Counter {
    value = 0;
    constructor(n) { if (n > 0) { this.value = n; } else { this.value = 1; } }
    adjust(n) {
      if (this.value < n) { this.value += n; changeX(this.value); }
      else if (this.value >= n) { this.value--; changeY(this.value); }
    }
  }
  let result = 0;
  onStart(() => {
    let first = new Counter(2); let alias = first; let second = new Counter(-1);
    alias.adjust(3); second.adjust(1); result = first.value * 10 + second.value;
  });`;
  const expectedActions = [];
  const context = vm.createContext({ onStart(fn) { fn(); }, changeX: x => expectedActions.push(['changeX', x]), changeY: y => expectedActions.push(['changeY', y]) });
  const expected = vm.runInContext(`${code}\nresult`, context);
  const program = parseJavaScript(template(), 'actors', 'actor', code);
  const actualActions = [];
  assert.equal(runLowered(program, undefined, actualActions).result, expected);
  assert.equal(expected, 50);
  assert.deepEqual(actualActions, expectedActions);
  const blocks = Object.values(compileSource(template(), program, { scoped: true }).theatre.actors.actor.block_data_json.blocks);
  assert.ok(blocks.some(block => block.type === 'controls_if'));
  assert.ok(blocks.some(block => block.type === 'logic_compare'));
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A { x = 0; f() { if (this.x === 0) { this.x++; } } }\nonStart(() => {});'), /OOP condition requires a numeric comparison/);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A { x = 0; f() { if (this.x > 0) { this.missing++; } } }\nonStart(() => {});'), /Unknown field missing/);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A { x = 0; f() { if (this.x > 0) { while (true) {} } } }\nonStart(() => {});'), /Methods support/);
});

test('OOP start supports branching with existing objects and rejects scoped allocations', () => {
  const code = `class Counter { value = 0; add(n) { this.value += n; } }
let result = 0;
onStart(() => {
  let a = new Counter(); let b = new Counter(); let selected = a;
  a.add(2); b.add(7);
  if (a.value > b.value) { selected = a; }
  else if (b.value > 3) { selected = b; selected.add(1); }
  else { selected.value++; }
  result = selected.value;
});`;
  const context = vm.createContext({ onStart(fn) { fn(); } });
  const expected = vm.runInContext(`${code}\nresult`, context);
  const program = parseJavaScript(template(), 'actors', 'actor', code);
  assert.equal(runLowered(program).result, expected);
  assert.equal(expected, 8);
  const blocks = Object.values(compileSource(template(), program, { scoped: true }).theatre.actors.actor.block_data_json.blocks);
  assert.equal(blocks.filter(block => block.type === 'controls_if').length, 2);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A {}\nonStart(() => { if (1 < 2) { let a = new A(); } });'), /Object declarations inside branches or loops/);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A {}\nonStart(() => { if (1 < 2) { } else changeX(1); });'), /If branches must use braces/);
});
test('OOP logical conditions preserve branch results', () => {
  const code = `class Counter {
    constructor(value) { this.value = value; }
    check(limit) { if ((this.value > 0 && this.value < limit) || this.value >= 10) { this.value++; } else { this.value--; } }
  }
  let result = 0;
  onStart(() => { let a = new Counter(2); let b = new Counter(8); let c = new Counter(10); a.check(5); b.check(5); c.check(5); result = a.value * 100 + b.value * 10 + c.value; });`;
  const context = vm.createContext({ onStart(fn) { fn(); } });
  const expected = vm.runInContext(`${code}\nresult`, context);
  const program = parseJavaScript(template(), 'actors', 'actor', code);
  assert.equal(runLowered(program).result, expected);
  assert.equal(expected, 381);
  assert.ok(Object.values(compileSource(template(), program, { scoped: true }).theatre.actors.actor.block_data_json.blocks).some(block => block.type === 'controls_if'));
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A { x = 0; f() { if (this.x > 0 && this.x === 1) {} } } onStart(() => {});'), /OOP condition requires a numeric comparison/);
});

test('OOP conditions support negated comparisons and logical combinations', () => {
  const code = `class Counter {
    constructor(value) { this.value = value; }
    check(limit) {
      if (!(this.value < limit)) { this.value += 10; }
      if (!((this.value > 0 && this.value < 5) || this.value >= 20)) { this.value += 100; }
    }
  }
  let result = 0;
  onStart(() => {
    let a = new Counter(5); let b = new Counter(2);
    a.check(5); b.check(5); result = a.value * 100 + b.value;
  });`;
  const context = vm.createContext({ onStart(fn) { fn(); } });
  const expected = vm.runInContext(`${code}\nresult`, context);
  const program = parseJavaScript(template(), 'actors', 'actor', code);
  assert.equal(runLowered(program).result, expected);
  assert.equal(expected, 11502);
  const blocks = Object.values(compileSource(template(), program, { scoped: true }).theatre.actors.actor.block_data_json.blocks);
  assert.ok(blocks.some(block => block.type === 'logic_compare'));
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A { x = 0; f() { if (!this.x) { this.x++; } } } onStart(() => {});'), /OOP condition requires/);
});

test('OOP negation preserves unordered numeric comparisons', () => {
  const code = `class Counter {
    value = 0;
    check(n) {
      if (!(n < 1)) { this.value += 1; }
      if (!(n >= 1 || n < 0)) { this.value += 10; }
    }
  }
  let result = 0;
  onStart(() => { let c = new Counter(); c.check(0 / 0); result = c.value; });`;
  const expected = vm.runInNewContext(`${code}\nresult`, { onStart(fn) { fn(); } });
  const program = parseJavaScript(template(), 'actors', 'actor', code);
  assert.equal(expected, 11);
  assert.equal(runLowered(program).result, expected);
  const workspace = compileSource(template(), program, { scoped: true }).theatre.actors.actor.block_data_json;
  assert.ok(Object.values(workspace.blocks).some(block => block.type === 'logic_negate'));
});

test('OOP conditions support native equality predicates and negation', () => {
  const code = `class Counter {
    constructor(value) { this.value = value; }
    check(expected) {
      if (equals(this.value, expected)) { this.value += 1; }
      if (!notEquals(this.value, expected)) { this.value += 10; }
    }
  }
  let result = 0;
  onStart(() => { let a = new Counter(2); a.check(2); result = a.value; });`;
  const context = vm.createContext({ onStart(fn) { fn(); }, equals: (a, b) => a === b, notEquals: (a, b) => a !== b });
  const expected = vm.runInContext(`${code}\nresult`, context);
  const program = parseJavaScript(template(), 'actors', 'actor', code);
  assert.equal(runLowered(program).result, expected);
  assert.equal(expected, 3);
  const blocks = Object.values(compileSource(template(), program, { scoped: true }).theatre.actors.actor.block_data_json.blocks);
  assert.ok(blocks.filter(block => block.type === 'logic_compare').length >= 2);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A { x = 0; f() { if (equals(this.x)) {} } } onStart(() => {});'), /expects two arguments/);
});

test('OOP conditions support boolean literals and their negation', () => {
  const code = `class Counter { value = 0; check() { if (true) { this.value++; } if (!false) { this.value++; } } }
  let result = 0;
  onStart(() => { let a = new Counter(); a.check(); result = a.value; });`;
  const context = vm.createContext({ onStart(fn) { fn(); } });
  const expected = vm.runInContext(`${code}\nresult`, context);
  const program = parseJavaScript(template(), 'actors', 'actor', code);
  assert.equal(runLowered(program).result, expected);
  assert.equal(expected, 2);
});

test('constructors introduce numeric fields with definite initialization', () => {
  const code = `class Enemy {
    constructor(health) { this.health = health; this.maxHealth = this.health + 10; }
    damage(amount) { this.health -= amount; }
    remaining() { return this.health; }
  }
  let result = 0;
  onStart(() => {
    let enemy = new Enemy(100); let alias = enemy;
    alias.damage(10); result = enemy.remaining() + enemy.maxHealth;
  });`;
  const context = vm.createContext({ onStart(fn) { fn(); } });
  const expected = vm.runInContext(`${code}\nresult`, context);
  const program = parseJavaScript(template(), 'actors', 'actor', code);
  assert.equal(runLowered(program).result, expected);
  assert.equal(expected, 200);
  const workspace = compileSource(template(), program, { scoped: true }).theatre.actors.actor.block_data_json;
  assert.equal(program.variables.filter(variable => variable.kind === 'list').length, 2);
  assert.ok(Object.values(workspace.blocks).some(block => block.type === 'lists_replace'));
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A { constructor() { this.a = this.b; this.b = 1; } }\nonStart(() => {});'), /Constructor cannot read an uninitialized field/);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A { constructor(n) { if (n > 0) { this.a = n; } } }\nonStart(() => {});'), /Unknown field a/);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A { x() {} constructor() { this.x = 1; } }\nonStart(() => {});'), /Field and method cannot share/);
});

test('OOP numeric unary minus reads current fields and parameters', () => {
  const code = `class Counter { value = 2; negate(n) { this.value = -this.value + -n; } get() { return -this.value; } }
  let result = 0;
  onStart(() => { let c = new Counter(); c.negate(3); result = c.get(); });`;
  const context = vm.createContext({ onStart(fn) { fn(); } });
  const expected = vm.runInContext(`${code}\nresult`, context);
  const program = parseJavaScript(template(), 'actors', 'actor', code);
  assert.equal(runLowered(program).result, expected);
  assert.equal(expected, 5);
  assert.ok(Object.values(compileSource(template(), program, { scoped: true }).theatre.actors.actor.block_data_json.blocks).some(block => block.type === 'math_arithmetic'));
});

test('OOP numeric expressions support JavaScript remainder syntax', () => {
  const code = `class Counter { value = 11; reduce(n) { this.value %= n; } remainder(n) { return this.value % n; } }
  let result = 0;
  onStart(() => { let c = new Counter(); c.reduce(4); result = c.remainder(4); });`;
  const context = vm.createContext({ onStart(fn) { fn(); } });
  const expected = vm.runInContext(`${code}\nresult`, context);
  const program = parseJavaScript(template(), 'actors', 'actor', code);
  assert.equal(runLowered(program).result, expected);
  assert.equal(expected, 3);
  const blocks = Object.values(compileSource(template(), program, { scoped: true }).theatre.actors.actor.block_data_json.blocks);
  assert.ok(blocks.some(block => block.type === 'math_modulo'));
});

test('OOP numeric expressions support Math.abs and Math.sqrt', () => {
  const code = `class Counter { value = -9; result() { return Math.abs(this.value) + Math.sqrt(16); } }
  let result = 0;
  onStart(() => { let c = new Counter(); result = c.result(); });`;
  const expected = vm.runInNewContext(`${code}\nresult`, { onStart(fn) { fn(); } });
  const program = parseJavaScript(template(), 'actors', 'actor', code);
  assert.equal(runLowered(program).result, expected);
  assert.equal(expected, 13);
  const blocks = Object.values(compileSource(template(), program, { scoped: true }).theatre.actors.actor.block_data_json.blocks);
  assert.ok(blocks.some(block => block.type === 'math_single' && block.fields.OP === 'ABS'));
  assert.ok(blocks.some(block => block.type === 'math_single' && block.fields.OP === 'ROOT'));
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A { f() { return Math.floor(2.5); } } onStart(() => {});'), /unsupported/);
});

test('OOP Math calls reject shadowed names and optional calls', () => {
  const parse = code => parseJavaScript(template(), 'actors', 'actor', code);
  assert.throws(() => parse('class A { f(Math) { return Math.abs(2); } } onStart(() => {});'), /Math is shadowed/);
  assert.throws(() => parse('class A { f() { let Math = 2; changeX(Math.abs(1)); } } onStart(() => {});'), /Math is shadowed/);
  assert.throws(() => parse('class A {} let r = 0; onStart(() => { let Math = 2; r = Math.abs(1); });'), /Math is shadowed/);
  assert.throws(() => parse('class Math { abs = 1; } let r = 0; onStart(() => { r = Math.abs(1); });'), /Math is shadowed/);
  assert.throws(() => parse('class A { f() { return Math.abs?.(2); } } onStart(() => {});'), /Unsupported OOP expression|unsupported/);
});
test('OOP events support standalone numeric scalar updates', () => {
  const code = 'class Counter { value = 2; } let result = 0; onStart(() => { let c = new Counter(); result++; ++result; result--; --result; result += c.value; });';
  const context = vm.createContext({ onStart(fn) { fn(); } });
  const expected = vm.runInContext(`${code}\nresult`, context);
  const program = parseJavaScript(template(), 'actors', 'actor', code);
  assert.equal(runLowered(program).result, expected);
  assert.equal(expected, 2);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A {} onStart(() => { let a = new A(); a++; });'), /Unsupported OOP statement/);
});
test('OOP start supports numeric local values without exposing their names as project variables', () => {
  const code = `class Counter { constructor(n) { this.value = n; } add(n) { this.value += n; } get(n) { return this.value + n; } }
  let result = 0;
  onStart(() => {
    let first = 4; const offset = first + 1; let object = new Counter(offset);
    first++; object.add(first); let total = object.get(3); first = total; first *= 2; result = first;
  });`;
  const context = vm.createContext({ onStart(fn) { fn(); } });
  const expected = vm.runInContext(`${code}\nresult`, context);
  const program = parseJavaScript(template(), 'actors', 'actor', code);
  assert.equal(runLowered(program).result, expected);
  assert.equal(expected, 26);
  assert.ok(!program.variables.some(variable => ['first', 'offset', 'object'].includes(variable.name)));
  assert.doesNotThrow(() => compileSource(template(), program, { scoped: true }));
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A {} onStart(() => { const count = 1; count++; });'), /Cannot assign to a const local/);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A {} onStart(() => { let count; });'), /Local variables require an initializer/);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A {} onStart(() => { let count = count; });'), /Expected a numeric parameter or declared scalar/);
});

test('OOP start repeat captures count once and operates on existing objects', () => {
  const code = `class Counter { value = 3; dec() { this.value--; } }
  let result = 0;
  onStart(() => {
    let counter = new Counter();
    repeat(counter.value, () => { counter.dec(); result += 1; });
    if (counter.value < 1) { result += 10; }
  });`;
  const context = vm.createContext({ onStart(fn) { fn(); }, repeat(count, fn) { for (let i = 0; i < count; i++) fn(); } });
  const expected = vm.runInContext(`${code}\nresult`, context);
  const program = parseJavaScript(template(), 'actors', 'actor', code);
  assert.equal(runLowered(program).result, expected);
  assert.equal(expected, 13);
  const blocks = Object.values(compileSource(template(), program, { scoped: true }).theatre.actors.actor.block_data_json.blocks);
  assert.ok(blocks.some(block => block.type === 'repeat_n_times'));
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A {}\nonStart(() => { repeat(2, () => { let a = new A(); }); });'), /Object declarations inside branches or loops/);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A {}\nonStart(() => { repeat(2, async () => {}); });'), /Expected repeat/);
});

test('OOP method repeat preserves lexical this and captures its count', () => {
  const code = `class Counter {
    value = 0;
    add(n) { repeat(n, () => { this.value++; changeX(this.value); }); }
  }
  let result = 0;
  onStart(() => { let a = new Counter(); let alias = a; alias.add(3); result = a.value; });`;
  const expectedActions = [];
  const context = vm.createContext({ onStart(fn) { fn(); }, repeat(n, fn) { for (let i = 0; i < n; i++) fn(); }, changeX(x) { expectedActions.push(['changeX', x]); } });
  const expected = vm.runInContext(`${code}\nresult`, context);
  const program = parseJavaScript(template(), 'actors', 'actor', code);
  const actualActions = [];
  assert.equal(runLowered(program, undefined, actualActions).result, expected);
  assert.deepEqual(actualActions, expectedActions);
  assert.deepEqual(actualActions, [['changeX', 1], ['changeX', 2], ['changeX', 3]]);
  assert.ok(Object.values(compileSource(template(), program, { scoped: true }).theatre.actors.actor.block_data_json.blocks).some(block => block.type === 'repeat_n_times'));
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A { value = 0; f(repeat) { repeat(2, () => { this.value++; }); } }\nonStart(() => {});'), /Action repeat is shadowed/);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A { value = 0; f() { repeat(2, () => { let a = 1; }); } }\nonStart(() => {});'), /Methods support/);
});

test('method and constructor numeric locals keep per-call values and lexical scope', () => {
  const code = `class Counter {
    value = 0;
    constructor(n) { const initial = n + 1; this.value = initial; }
    add(n) { let step = n; const limit = step + 1; repeat(2, () => { this.value += step; step++; }); if (step > limit) { this.value += step; } }
  }
  let result = 0;
  onStart(() => { let a = new Counter(1); let b = new Counter(3); a.add(2); b.add(1); result = a.value * 100 + b.value; });`;
  const context = vm.createContext({ onStart(fn) { fn(); }, repeat(n, fn) { for (let i = 0; i < n; i++) fn(); } });
  const expected = vm.runInContext(`${code}\nresult`, context);
  const program = parseJavaScript(template(), 'actors', 'actor', code);
  assert.equal(runLowered(program).result, expected);
  assert.equal(expected, 1110);
  assert.doesNotThrow(() => compileSource(template(), program, { scoped: true }));
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A { x = 0; f() { const n = 1; n++; } } onStart(() => {});'), /Cannot assign to a const local/);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A { x = 0; f(n) { n++; } } onStart(() => {});'), /Only method local variables can be assigned/);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'let n = 1; class A { x = 0; f() { this.x = n; let n = 2; } } onStart(() => {});'), /Method local used before initialization/);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A { x = 0; f() { if (this.x > 0) { let n = 1; } } } onStart(() => {});'), /Methods support/);
});
test('OOP methods and start support waitUntil, repeatUntil and forever APIs', () => {
  const code = `class Counter { value = 0; advance() { repeatUntil(this.value >= 3, () => { this.value++; }); waitUntil(this.value >= 3); forever(() => { this.value--; }); } }
  let result = 0;
  onStart(() => { let c = new Counter(); c.advance(); result = c.value; });`;
  const program = parseJavaScript(template(), 'actors', 'actor', code);
  const blocks = Object.values(compileSource(template(), program, { scoped: true }).theatre.actors.actor.block_data_json.blocks);
  assert.ok(blocks.some(block => block.type === 'repeat_forever_until'));
  assert.ok(blocks.some(block => block.type === 'wait_until'));
  assert.ok(blocks.some(block => block.type === 'repeat_forever'));
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A { x = 0; f() { waitUntil(this.x); } } onStart(() => {});'), /OOP condition requires/);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A { x = 0; f() { repeatUntil(this.x > 0, async () => {}); } } onStart(() => {});'), /requires a synchronous callback/);
});

test('OOP control APIs reject shadowing in methods and start events', () => {
  const parse = code => parseJavaScript(template(), 'actors', 'actor', code);
  for (const [name, args] of [['waitUntil', 'true'], ['repeatUntil', 'true, () => {}'], ['forever', '() => {}']]) {
    assert.throws(() => parse(`class A { f(${name}) { ${name}(${args}); } } onStart(() => {});`), new RegExp(`Action ${name} is shadowed`));
    assert.throws(() => parse(`class A { f() { ${name}(${args}); let ${name} = 1; } } onStart(() => {});`), new RegExp(`Action ${name} is shadowed`));
    assert.throws(() => parse(`class A {} onStart(() => { ${name}(${args}); let ${name} = 1; });`), new RegExp(`conflicts with action ${name}`));
  }
  assert.throws(() => parse('class A { f() { changeX(1); let changeX = 2; } } onStart(() => {});'), /Action changeX is shadowed/);
  assert.throws(() => parse('class A { f() { repeat(1, () => {}); let repeat = 2; } } onStart(() => {});'), /Action repeat is shadowed/);
});

test('OOP code resolves existing global and entity-local scalars and rejects ambiguity', () => {
  const p = template();
  p.variables.score = { id: 'score', name: 'score', type: 'any', is_global: true, value: 0 };
  p.variables.health = { id: 'health', name: 'health', type: 'any', is_global: false, current_entity: 'actor', value: 4 };
  p.variable_order.push('score', 'health');
  const code = 'class A { x = 1; } onStart(() => { let a = new A(); score = a.x + health; });';
  const program = parseJavaScript(p, 'actors', 'actor', code);
  assert.equal(runLowered(program).score, 5);
  assert.doesNotThrow(() => compileSource(p, program, { scoped: true }));
  p.variables.duplicate = { id: 'duplicate', name: 'health', type: 'any', is_global: true, value: 2 };
  p.variable_order.push('duplicate');
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', code), /Expected a numeric parameter or declared scalar/);
});

test('instance limit, reserved data collisions and repeat compilation are checked', () => {
  const p = template();
  const code = 'class A { x = 0; }\nonStart(() => { let a = new A(); });';
  const program = parseJavaScript(p, 'actors', 'actor', code);
  const list = program.variables.find(v => v.kind === 'list');
  const collision = template();
  collision.variables.unrelated = { id: 'unrelated', name: list.name, type: 'list', is_global: true, value: [] };
  assert.throws(() => parseJavaScript(collision, 'actors', 'actor', code), /OOP generated variable conflict/);
  const idCollision = template();
  idCollision.variables[list.id] = { id: list.id, name: 'user data', type: 'list', is_global: true, value: [] };
  assert.throws(() => parseJavaScript(idCollision, 'actors', 'actor', code), /OOP generated variable conflict/);
  const declarations = Array.from({ length: 257 }, (_, i) => `let a${i} = new A();`).join('\n');
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', `class A {}\nonStart(() => {\n${declarations}\n});`), /259:12: OOP instance limit exceeded/);
});

test('unsupported constructs report original source locations', () => {
  assert.throws(() => lower(template(), 'class A extends B {}\nonStart(() => {});'), /^Error: 1:1:.*inheritance/);
  assert.throws(() => lower(template(), 'class A { x = 0; }\nonStart(() => {\n let a = new A();\n a["x"] = 2;\n});'), /^Error: 4:2:.*Dynamic/);
  assert.throws(() => lower(template(), 'class A {}\nonStart(() => { let a = new A(); });\nonClick(() => { a.x = 1; });'), /^Error: 3:/);
  assert.throws(() => lower(template(), 'class A { m(n) { return n++; } }\nonStart(() => {});'), /Unsupported OOP expression/);
  assert.throws(() => lower(template(), 'class A { x = 0; x() {} }\nonStart(() => {});'), /Field and method cannot share/);
  assert.throws(() => lower(template(), 'class A { x = 0; unused() { this.missing = 1; } }\nonStart(() => {});'), /Unknown field missing/);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A {}\n\nconst result = 0;\nonStart(() => {});'), /^Error: 3:1: Only top-level let/);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A {}\n\nlet result = "text";\nonStart(() => {});'), /^Error: 3:5: Expected a finite numeric/);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A { x = this.y; y = 1; }\nonStart(() => {});'), /1:15: Field initializer can only read earlier/);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A { f(n) {} }\nonStart(() => {\n let a = new A();\n a.f();\n});'), /^Error: 4:2: Wrong method argument count/);
  assert.equal(lower(template(), 'onStart(() => {});'), null);
});

test('ordinary events coexist with OOP start without accessing its local references', () => {
  const code = `class Counter { value = 0; add() { this.value++; } }
let score = 0;
onClick(() => { score += 1; });
onStart(() => { let counter = new Counter(); counter.add(); score = counter.value; });
onMessage('reset', () => { score = 0; });`;
  const program = parseJavaScript(template(), 'actors', 'actor', code);
  assert.deepEqual(program.entities[0].scripts.map(script => script.event), ['spriteClick', 'start', 'message']);
  const workspace = compileSource(template(), program, { scoped: true }).theatre.actors.actor.block_data_json;
  const types = Object.values(workspace.blocks).map(block => block.type);
  assert.ok(types.includes('sprite_on_tap'));
  assert.ok(types.includes('start_on_click'));
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class moveSteps {}\nonStart(() => { moveSteps(1); });'), /Class moveSteps cannot be called without new/);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A {}\nonStart(() => {});\nonClick(() => { changeX(missing); });'), /^Error: 3:/);
});

test('lowered list operations match JavaScript reference aliases and constructors', () => {
  const code = `class Counter {
    value = 1;
    initialCopy = this.value + 2;
    constructor(n) { this.value += n; }
    add(n) { this.value += n; }
    getValue() { return this.value; }
  }
  let result = 0;
  onStart(() => {
    let first = new Counter(2);
    let alias = first;
    let second = new Counter(10);
    alias.add(2); second.add(7);
    result = alias.getValue() * 100 + second.getValue() + first.initialCopy;
  });`;
  const context = { onStart(fn) { fn(); } };
  vm.createContext(context);
  const expected = vm.runInContext(`${code}\nresult`, context);
  const program = lower(template(), code);
  const compiled = compileSource(template(), program, { scoped: true });
  assert.ok(Object.values(compiled.theatre.actors.actor.block_data_json.blocks).some(b => b.type === 'lists_get_value'));
  const values = runLowered(program);
  assert.equal(values.result, expected);
});

test('return expression reads current receiver repeatedly after construction, mutation and alias reassignment', () => {
  const code = `class Counter {
    value = 1;
    constructor(n) { this.value += n; }
    add(n) { this.value += n; }
    get() { return this.value * 2 + 1; }
  }
  let before = 0; let after = 0; let mixed = 0; let reassigned = 0; let scalar = 100;
  onStart(() => {
    let first = new Counter(2);
    let alias = first;
    let second = new Counter(9);
    before = alias.get();
    alias.add(4);
    after = first.get();
    mixed = first.get() + alias.get() * 2 + second.get();
    alias = second;
    reassigned = alias.get() * 100 + first.get();
    scalar -= first.get(); scalar *= 2; scalar /= 5;
  });`;
  const context = vm.createContext({ onStart(fn) { fn(); } });
  const expected = Array.from(vm.runInContext(`${code}\n[before, after, mixed, reassigned, scalar]`, context));
  const program = parseJavaScript(template(), 'actors', 'actor', code);
  const actual = runLowered(program);
  assert.deepEqual([actual.before, actual.after, actual.mixed, actual.reassigned, actual.scalar], expected);
  assert.deepEqual(expected, [7, 15, 66, 2115, 34]);
});

test('return methods reject unsafe calls and invalid bodies at source locations', () => {
  const parse = code => parseJavaScript(template(), 'actors', 'actor', code);
  assert.throws(() => parse('class A { x = 1; get() { return this.get(); } }\nonStart(() => {});'), /1:33: Nested method calls/);
  assert.throws(() => parse('class A { x = 1; get() { this.x = 2; return this.x; } }\nonStart(() => {});'), /1:38: Methods support/);
  assert.throws(() => parse('class A { x = 1; get() { return this.x; } }\nonStart(() => {\n let a = new A();\n a.get();\n});'), /4:2: Return method must be used/);
  assert.throws(() => parse('class A { x = 1; get() { return this.x; } }\nlet r = 0;\nonStart(() => {\n let a = new A();\n r = a.get(1);\n});'), /5:6: Wrong method argument count/);
  assert.throws(() => parse('class A { get() { return 1; } }\nonStart(() => {});\nonStart(() => {});'), /OOP requires exactly one onStart/);
  assert.throws(() => parse('class A { x = 1; get() { return this.x++; } }\nonStart(() => {});'), /Unsupported OOP expression/);
  assert.throws(() => parse('class A { get() { return 1; } }\nonStart(() => {\n let a = new A();\n a.get(a.get());\n});'), /Return method must be used/);
});

test('parameterized pure returns capture each argument once in source order', () => {
  const code = `class Counter {
    value = 1;
    constructor(n) { this.value = n; }
    sum(a, b) { return a * 100 + b * 10 + a + this.value; }
  }
  let result = 0; let other = 0;
  onStart(() => {
    let a = new Counter(2); let b = new Counter(3); let alias = a;
    result = alias.sum(b.value, a.value);
    other = b.sum(a.value, b.value);
  });`;
  const context = vm.createContext({ onStart(fn) { fn(); } });
  const expected = Array.from(vm.runInContext(`${code}\n[result, other]`, context));
  const program = parseJavaScript(template(), 'actors', 'actor', code);
  const actual = runLowered(program);
  assert.deepEqual([actual.result, actual.other], expected);
  assert.deepEqual(expected, [325, 235]);
  actual.result = 999;
  assert.deepEqual([runLowered(program, actual).result, actual.other], expected);
  const statements = program.entities[0].scripts[0].body;
  const at = statements.findIndex(s => s.type === 'set' && s.name === 'result');
  assert.equal(statements[at - 2].value.type, 'listValue');
  assert.equal(statements[at - 1].value.type, 'listValue');
  assert.notEqual(statements[at - 2].value.index.name, statements[at - 1].value.index.name);
  const first = compileSource(template(), program, { scoped: true });
  const again = compileSource(first, parseJavaScript(first, 'actors', 'actor', code), { scoped: true });
  assert.equal(Object.keys(first.variables).length, Object.keys(again.variables).length);
});

test('parameterized returns reject unsupported contexts at original locations', () => {
  const prefix = 'class A { x = 1; f(a, b) { return a + b + a; } }\nlet r = 0;\nonStart(() => { let a = new A();\n';
  const parse = body => parseJavaScript(template(), 'actors', 'actor', prefix + body + '\n});');
  assert.throws(() => parse(' r = a.f(1);'), /4:6: Wrong method argument count/);
  assert.throws(() => parse(' r = 1 + a.f(1, 2);'), /4:10: Return methods with arguments require a direct scalar assignment/);
  assert.throws(() => parse(' r = a.f(a.f(1, 2), 3);'), /4:10: Nested method calls/);
  assert.throws(() => parse(' r = a.f(a.x++, 2);'), /4:10: Unsupported OOP expression/);
});
