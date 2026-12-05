const test = require('node:test');
const assert = require('node:assert/strict');
const { lowerOop } = require('../src/compiler/oop-lowering');
const { parseJavaScript } = require('../src/compiler/javascript-source');
const { compileSource } = require('../src/compiler/source-compiler');
const vm = require('node:vm');

const template = () => ({ variable_order: [], variables: {}, broadcasts: { scene: [] }, theatre: { actors: { actor: { scene: 'scene', block_data_json: { blocks: {}, connections: {}, comments: {} } } }, scenes: { scene: { block_data_json: { blocks: {}, connections: {}, comments: {} } } } } });
const lower = (p, text) => lowerOop(p, 'actors', 'actor', text, parseJavaScript);

function runLowered(program, previous) {
  const values = previous || Object.fromEntries(program.variables.map(v => [v.name, structuredClone(v.initial)]));
  const expr = n => {
    if (n.type === 'number') return n.value;
    if (n.type === 'variable') return values[n.name];
    if (n.type === 'listValue') return values[n.name][expr(n.index) - 1];
    if (n.type === 'binary') {
      const a = expr(n.left), b = expr(n.right);
      return ({ ADD: () => a + b, MINUS: () => a - b, MULTIPLY: () => a * b, DIVIDE: () => a / b, POWER: () => a ** b })[n.operator]();
    }
    throw new Error(`Unexpected expression ${n.type}`);
  };
  for (const node of program.entities[0].scripts[0].body) {
    if (node.type === 'set') values[node.name] = expr(node.value);
    else if (node.type === 'deleteList') values[node.name] = [];
    else if (node.type === 'appendList') values[node.name].push(expr(node.value));
    else if (node.type === 'replaceListItem') values[node.list.name][expr(node.index) - 1] = expr(node.value);
    else throw new Error(`Unexpected statement ${node.type}`);
  }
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
  assert.throws(() => lower(template(), 'class A {}\nonStart(() => {});\nonClick(() => {});'), /^Error: 3:1:/);
  assert.throws(() => lower(template(), 'class A { m(n) { return n++; } }\nonStart(() => {});'), /Unsupported OOP expression/);
  assert.throws(() => lower(template(), 'class A { x = 0; x() {} }\nonStart(() => {});'), /Field and method cannot share/);
  assert.throws(() => lower(template(), 'class A { x = 0; unused() { this.missing = 1; } }\nonStart(() => {});'), /Unknown field missing/);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A {}\n\nconst result = 0;\nonStart(() => {});'), /^Error: 3:1: Only top-level let/);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A {}\n\nlet result = "text";\nonStart(() => {});'), /^Error: 3:5: Expected a finite numeric/);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A { x = this.y; y = 1; }\nonStart(() => {});'), /1:15: Field initializer can only read earlier/);
  assert.throws(() => parseJavaScript(template(), 'actors', 'actor', 'class A { f(n) {} }\nonStart(() => {\n let a = new A();\n a.f();\n});'), /^Error: 4:2: Wrong method argument count/);
  assert.equal(lower(template(), 'onStart(() => {});'), null);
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
