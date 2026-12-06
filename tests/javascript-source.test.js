const test = require('node:test');
const assert = require('node:assert/strict');
const { parseJavaScript } = require('../src/compiler/javascript-source');
const { compileSource } = require('../src/compiler/source-compiler');
const { decompileEntity } = require('../src/compiler/source-decompiler');

function project() {
  return { variable_order: ['score', 'local'], broadcasts: { scene: [] }, variables: { score: { id: 'score', name: 'score', is_global: true, type: 'any', value: 0 }, local: { id: 'local', name: 'i', is_global: false, current_entity: 'actor', type: 'any', value: 1 } }, theatre: { actors: { actor: { scene: 'scene', block_data_json: { blocks: {}, connections: {}, comments: {} } }, other: { block_data_json: { blocks: { root: { id: 'root', type: 'start_on_click', parent_id: null } }, connections: { root: {} }, comments: {} } } }, scenes: { scene: { block_data_json: { blocks: {}, connections: {}, comments: {} } } } } };
}

test('16-bit dynamic shifts generate one evaluation per operand', () => {
  const p = project();
  for (const op of ['shiftLeft16', 'shiftRight16']) {
    const source = parseJavaScript(p, 'actors', 'actor', `onStart(() => { score = ${op}(random(0, 65535), random(0, 15)); });`);
    const output = compileSource(p, source, {scoped:true});
    const blocks = Object.values(output.theatre.actors.actor.block_data_json.blocks);
    assert.equal(blocks.filter(block => block.type === 'random').length, 2);
    assert.ok(blocks.some(block => block.type === 'math_arithmetic' && block.fields.OP === 'POWER'));
    assert.throws(() => parseJavaScript(p, 'actors', 'actor', `onStart(() => { score = ${op}(1, 16); });`), /shift count from 0 to 15/);
  }
});

test('32-bit unsigned shifts and complement compile and match reference values', () => {
  const p = project();
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = bitNot32(score); score = shiftLeft32(score, i); score = shiftRight32(score, i); });');
  const expressions = source.entities[0].scripts[0].body.map(statement => statement.value);
  let word = 0, count = 0;
  const evaluate = node => {
    if (node.type === 'number') return node.value;
    if (node.type === 'variable') return node.name === 'score' ? word : count;
    if (node.type === 'mathRound') return Math.floor(evaluate(node.value));
    if (node.type === 'modulo') return evaluate(node.left) % evaluate(node.right);
    if (node.type === 'binary') return ({MINUS:(a,b)=>a-b,MULTIPLY:(a,b)=>a*b,DIVIDE:(a,b)=>a/b,POWER:(a,b)=>a**b})[node.operator](evaluate(node.left), evaluate(node.right));
    throw new Error(`Unexpected ${node.type}`);
  };
  for (const value of [0,1,255,65535,0x7fffffff,0x80000000,0xffffffff,0x89abcdef]) for (count=0; count<32; count++) {
    word=value;
    assert.equal(evaluate(expressions[0]), (~word) >>> 0);
    assert.equal(evaluate(expressions[1]), (word << count) >>> 0);
    assert.equal(evaluate(expressions[2]), word >>> count);
  }
  const dynamic = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = shiftLeft32(random(0, 100), random(0, 31)); });');
  const output = compileSource(p, dynamic, {scoped:true});
  assert.equal(Object.values(output.theatre.actors.actor.block_data_json.blocks).filter(block => block.type === 'random').length, 2);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = shiftLeft32(1, 32); });'), /shift count from 0 to 31/);
});

test('single-return arithmetic functions inline without shared state or repeated arguments', () => {
  const p = project();
  const source = parseJavaScript(p, 'actors', 'actor', 'function combine(a, b) { return (a + 2) * b; } onStart(() => { score = combine(random(0, 10), random(0, 10)); });');
  assert.equal(source.entities[0].functions, undefined);
  const output = compileSource(p, source, {scoped:true});
  const blocks = Object.values(output.theatre.actors.actor.block_data_json.blocks);
  assert.equal(blocks.filter(block => block.type === 'random').length, 2);
  assert.ok(!blocks.some(block => block.type === 'procedures_2_callnoreturn'));
  for (const declaration of ['function f(a) { return a + a; }', 'function f(a, b) { return b - a; }', 'function f(a, b) { return a; }', 'function f(a) { return random(0, a); }']) {
    assert.throws(() => parseJavaScript(p, 'actors', 'actor', declaration), /exactly once in declaration order/);
  }
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'function f(a) { return a + 1; } onStart(() => { f(1); });'), /must be used as a value/);
});

test('experimental native return functions build calls and returns on every branch', () => {
  const p = project();
  const source = parseJavaScript(p, 'actors', 'actor', 'function max(a, b) { if (a > b) { return a; } else { return b; } } onStart(() => { score = max(random(0, 10), i); });', {nativeReturnFunctions:true});
  assert.equal(source.entities[0].functions[0].returnsValue, true);
  assert.equal(source.entities[0].scripts[0].body[0].value.type, 'callValue');
  const output = compileSource(p, source, {scoped:true});
  const blocks = Object.values(output.theatre.actors.actor.block_data_json.blocks);
  assert.equal(blocks.filter(block => block.type === 'procedures_2_callreturn').length, 1);
  assert.equal(blocks.filter(block => block.type === 'procedures_2_return_value').length, 2);
  assert.equal(blocks.filter(block => block.type === 'random').length, 1);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'function f(a) { if (a > 0) { return 1; } }', {nativeReturnFunctions:true}), /return a value on every path/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'function f(a) { return a; } onStart(() => { f(1); });', {nativeReturnFunctions:true}), /must be used as a value/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'function f(a) { repeat(1, () => { return a; }); return a; }', {nativeReturnFunctions:true}), /Returning from callbacks/);
  const recursive = parseJavaScript(p, 'actors', 'actor', 'function f(a) { if (a > 0) { return f(a - 1); } else { return 0; } } onStart(() => { score = f(2); });', {nativeReturnFunctions:true});
  assert.doesNotThrow(() => compileSource(p, recursive, {scoped:true}));
  const { createStageProject } = require('../src/project/stage-project');
  const config = {version:1, compiler:{nativeReturnFunctions:true}, scenes:[{name:'Scene',actors:[{name:'Actor',file:'actor.js'}]}]};
  assert.doesNotThrow(() => createStageProject(config, () => 'let score = 0; function f(a) { return a + a; } onStart(() => { score = f(2); });'));
});

test('opt-in function locals compile to explicit shared storage and reject recursion', () => {
  const p = project();
  const options = {nativeReturnFunctions:true, functionLocals:true};
  const code = 'function f(a) { let t = a + 1; const k = 2; if (a > 0) { t += k; } return t; } onStart(() => { score = f(3); });';
  const source = parseJavaScript(p, 'actors', 'actor', code, options);
  const locals = source.variables.filter(variable => variable.name.startsWith('__ctk_local_'));
  assert.equal(locals.length, 2);
  const fn = source.entities[0].functions[0];
  assert.equal(fn.body[0].type, 'set');
  assert.equal(fn.body.at(-1).value.variableId, locals[0].id);
  const output = compileSource(p, source, {scoped:true});
  assert.ok(locals.every(local => output.variables[local.id]?.is_global));
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'function f(a) { const t = a; t = 1; return t; }', options), /Cannot assign to const local/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'function f(a) { let t = t + a; return t; }', options), /used before initialization/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'function f(a) { let t = a; if (a > 0) { return f(a - 1); } else { return t; } }', options), /cannot be recursive/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'function f(a) { let t = a; return g(a); } function g(a) { return f(a); }', options), /cannot be recursive/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'function f(a) { if (a > 0) { let t = 1; } return a; }', options), /Function locals must be declared/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', code, {nativeReturnFunctions:true}), /Unsupported statement/);
  output.variables[locals[0].id].value = 42;
  const rebuilt = compileSource(output, parseJavaScript(output, 'actors', 'actor', code, options), {scoped:true});
  assert.equal(rebuilt.variables[locals[0].id].value, 42);
  delete rebuilt.variables[locals[0].id].__ctk_generated;
  assert.throws(() => parseJavaScript(rebuilt, 'actors', 'actor', code, options), /conflicts with existing data/);
});

test('inline list reader evaluates its address once and resolves the original list', () => {
  const p = project();
  p.variables.memory = {id:'memory', name:'memory', is_global:true, type:'list', value:[11,22]};
  p.variable_order.push('memory');
  const source = parseJavaScript(p, 'actors', 'actor', 'function readByte(address) { return memory[address]; } onStart(() => { score = readByte(random(0, 1)); });');
  const read = source.entities[0].scripts[0].body[0].value;
  assert.equal(read.type, 'listValue');
  assert.equal(read.variableId, 'memory');
  assert.equal(read.index.left.type, 'random');
  assert.equal(read.index.right.value, 1);
  const output = compileSource(p, source, {scoped:true});
  const blocks = Object.values(output.theatre.actors.actor.block_data_json.blocks);
  assert.equal(blocks.filter(block => block.type === 'random').length, 1);
  assert.equal(blocks.filter(block => block.type === 'lists_get_value').length, 1);
  const offset = parseJavaScript(p, 'actors', 'actor', 'function readNext(a) { return memory[a + 1]; } onStart(() => { score = readNext(random(0, 1)); });');
  const offsetRead = offset.entities[0].scripts[0].body[0].value;
  assert.equal(offsetRead.index.left.left.type, 'random');
  assert.equal(offsetRead.index.left.right.value, 1);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'function readTwice(a) { return memory[a + a]; }'), /exactly once/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'function readByte(a, b) { return memory[a] + b; }'), /exactly once/);
  p.variables.other = {id:'other', name:'memory', is_global:true, type:'list', value:[0]};
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'function readByte(a) { return memory[a]; }'), /uniquely named accessible list/);
});

test('work project compiler options control optional expansions', () => {
  const { createStageProject } = require('../src/project/stage-project');
  const config = {version:1, name:'Options', scenes:[{name:'Scene', actors:[{name:'Actor', file:'actor.js'}]}]};
  const inline = 'function add(a) { return a + 1; } onStart(() => { changeX(add(2)); });';
  assert.doesNotThrow(() => createStageProject(config, () => inline));
  assert.throws(() => createStageProject({...config, compiler:{inlineNumericFunctions:false}}, () => inline), /Inline numeric functions are disabled/);
  assert.throws(() => createStageProject({...config, compiler:{lookupTables:false}}, () => 'onStart(() => { changeX(bitAnd8(1, 2)); });'), /lookup tables are disabled/);
  assert.doesNotThrow(() => createStageProject({...config, compiler:{lookupTables:false}}, () => 'onStart(() => { changeX(shiftLeft16(1, 2)); });'));
  assert.throws(() => createStageProject({...config, compiler:{lookupTables:'false'}}, () => inline), /boolean/);
  assert.throws(() => createStageProject({...config, compiler:{unknown:true}}, () => inline), /compiler must contain/);
});

test('sharded byte memory builds native lists and chooses the correct shard', () => {
  const { createStageProject } = require('../src/project/stage-project');
  const options = {byteMemories:[{name:'ram',size:10,shardSize:4}]};
  const config = {version:1,name:'Memory',compiler:options,scenes:[{name:'Scene',actors:[{name:'Actor',file:'actor.js'}]}]};
  const code = 'let result = 0; function store(a, v) { writeMemoryByte("ram", a, v); } function load(a) { readMemoryByte("ram", a, result); } onStart(() => { store(4, 7); load(4); });';
  const output = createStageProject(config, () => code);
  assert.deepEqual([0,1,2].map(i => output.variables[`__ctk_memory_ram_${i}`].value.length), [4,4,2]);
  const actor = Object.values(output.theatre.actors)[0];
  const blocks = Object.values(actor.block_data_json.blocks);
  assert.equal(blocks.filter(block => block.type === 'lists_replace').length, 3);
  assert.equal(blocks.filter(block => block.type === 'lists_get_value').length, 3);
  const actorId = Object.keys(output.theatre.actors)[0];
  const program = parseJavaScript(output, 'actors', actorId, code, options);
  const functions = program.entities[0].functions;
  const memory = [Array(4).fill(0), Array(4).fill(0), Array(2).fill(0)];
  let address = 0, byte = 0, result = -1;
  const evalNode = node => {
    if (node.type === 'number') return node.value;
    if (node.type === 'parameter') return node.name === 'a' ? address : byte;
    if (node.type === 'binary') return node.operator === 'ADD' ? evalNode(node.left) + evalNode(node.right) : evalNode(node.left) - evalNode(node.right);
    if (node.type === 'compare') return node.operator === 'GTE' ? evalNode(node.left) >= evalNode(node.right) : evalNode(node.left) < evalNode(node.right);
    if (node.type === 'listValue') return memory[Number(node.variableId.at(-1))][evalNode(node.index) - 1];
    throw new Error(`Unexpected ${node.type}`);
  };
  const execute = body => body.forEach(node => {
    if (node.type === 'if') execute(evalNode(node.test) ? node.then : node.else || []);
    else if (node.type === 'set') result = evalNode(node.value);
    else if (node.type === 'replaceListItem') memory[Number(node.list.variableId.at(-1))][evalNode(node.index) - 1] = evalNode(node.value);
    else throw new Error(`Unexpected ${node.type}`);
  });
  for (const i of [0,3,4,7,8,9]) { address = i; byte = i + 40; execute(functions[0].body); result = -1; execute(functions[1].body); assert.equal(result, byte); }
  for (const i of [-1,10]) { address = i; result = -1; execute(functions[1].body); assert.equal(result, -1); }
  assert.throws(() => parseJavaScript(output, 'actors', actorId, 'onStart(() => { readMemoryByte("ram", random(0, 9), result); });', options), /function parameter/);
  assert.throws(() => createStageProject({...config,compiler:{byteMemories:[{name:'ram',size:129,shardSize:1}]}}, () => code), /at most 128 shards/);
  const { compileJavaScriptProject } = require('../src/compiler/javascript-project');
  output.variables.__ctk_memory_ram_0.value[0] = 123;
  const before = JSON.stringify(output.variables.__ctk_memory_ram_0);
  const rebuilt = compileJavaScriptProject(output, [{kind:'actors',id:actorId,source:code}], options);
  assert.equal(JSON.stringify(rebuilt.variables.__ctk_memory_ram_0), before);
  assert.equal(rebuilt.variable_order.filter(id => id === '__ctk_memory_ram_0').length, 1);
  assert.throws(() => compileJavaScriptProject(output, [{kind:'actors',id:actorId,source:code}], {byteMemories:[{name:'ram',size:9,shardSize:4}]}), /conflicts/);
  delete rebuilt.variables.__ctk_memory_ram_0.__ctk_generated;
  assert.throws(() => compileJavaScriptProject(rebuilt, [{kind:'actors',id:actorId,source:code}], options), /conflicts/);
  const partial = structuredClone(output);
  delete partial.variables.__ctk_memory_ram_1;
  assert.throws(() => compileJavaScriptProject(partial, [{kind:'actors',id:actorId,source:code}], options), /conflicts/);
  const invalid = structuredClone(output);
  invalid.variables.__ctk_memory_ram_0.value[1] = 256;
  assert.throws(() => compileJavaScriptProject(invalid, [{kind:'actors',id:actorId,source:code}], options), /conflicts/);
  assert.equal(JSON.stringify(output.variables.__ctk_memory_ram_0), before);
});

test('byte memory supports more than one MiB and rejects over-budget configuration', () => {
  const { createStageProject } = require('../src/project/stage-project');
  const { validateCompilerOptions } = require('../src/compiler/javascript-project');
  const config = {version:1,compiler:{byteMemories:[{name:'ram',size:1048577,shardSize:100000}]},scenes:[{name:'Scene',actors:[{name:'Actor',file:'a.js'}]}]};
  const built = createStageProject(config, () => 'let result = 0; function read(a) { readMemoryByte("ram", a, result); } onStart(() => { read(1048576); });');
  assert.equal(built.variables.__ctk_memory_ram_10.value.length, 48577);
  assert.doesNotThrow(() => validateCompilerOptions({byteMemories:[{name:'ram',size:4194304}]}));
  assert.throws(() => validateCompilerOptions({byteMemories:[{name:'ram',size:4194305}]}), /Invalid byte memory/);
});

test('byte-memory dispatch depth remains logarithmic in shard count', () => {
  const { createStageProject } = require('../src/project/stage-project');
  const options = {byteMemories:[{name:'ram',size:128,shardSize:1}]};
  const code = 'let result = 0; function read(a) { readMemoryByte("ram", a, result); } onStart(() => { read(1); });';
  const config = {version:1,compiler:options,scenes:[{name:'Scene',actors:[{name:'Actor',file:'a.js'}]}]};
  const project = createStageProject(config, () => code);
  const actorId = Object.keys(project.theatre.actors)[0];
  const program = parseJavaScript(project, 'actors', actorId, code, options);
  const depth = node => node.type === 'if' ? 1 + Math.max(0, ...(node.then || []).map(depth), ...(node.else || []).map(depth)) : 0;
  assert.equal(depth(program.entities[0].functions[0].body[0]), 9);
});

test('expression memory read dispatches across shards and evaluates the address once', () => {
  const { createStageProject } = require('../src/project/stage-project');
  const options = {nativeReturnFunctions:true, byteMemories:[{name:'ram',size:10,shardSize:4}]};
  const code = 'let result = 0; onStart(() => { result = memoryByte("ram", random(0, 9)); result = memoryByte("ram", result); });';
  const config = {version:1,compiler:options,scenes:[{name:'Scene',actors:[{name:'Actor',file:'a.js'}]}]};
  const project = createStageProject(config, () => code);
  const actorId = Object.keys(project.theatre.actors)[0];
  const source = parseJavaScript(project, 'actors', actorId, code, options);
  const helpers = source.entities[0].functions.filter(fn => fn.name === '__ctk_memoryByte_ram_v1');
  assert.equal(helpers.length, 1);
  const blocks = Object.values(project.theatre.actors[actorId].block_data_json.blocks);
  assert.equal(blocks.filter(block => block.type === 'random').length, 1);
  assert.equal(blocks.filter(block => block.type === 'procedures_2_callreturn').length, 2);
  assert.equal(blocks.filter(block => block.type === 'lists_get_value').length, 3);
  const data = [[10,11,12,13],[14,15,16,17],[18,19]];
  let address = 0;
  const evalNode = node => {
    if (node.type === 'number') return node.value;
    if (node.type === 'parameter') return address;
    if (node.type === 'binary') return node.operator === 'ADD' ? evalNode(node.left) + evalNode(node.right) : evalNode(node.left) - evalNode(node.right);
    if (node.type === 'compare') return node.operator === 'GTE' ? evalNode(node.left) >= evalNode(node.right) : evalNode(node.left) < evalNode(node.right);
    if (node.type === 'listValue') return data[Number(node.variableId.at(-1))][evalNode(node.index) - 1];
    throw new Error(`Unexpected ${node.type}`);
  };
  const execute = body => {
    for (const node of body) {
      if (node.type === 'returnValue') return evalNode(node.value);
      if (node.type === 'if') return execute(evalNode(node.test) ? node.then : node.else);
    }
  };
  for (address = -1; address <= 10; address++) assert.equal(execute(helpers[0].body), address < 0 || address >= 10 ? 0 : address + 10);
  assert.throws(() => parseJavaScript(project, 'actors', actorId, 'onStart(() => { result = memoryByte("ram", 1); });', {byteMemories:options.byteMemories}), /nativeReturnFunctions/);
  assert.throws(() => parseJavaScript(project, 'actors', actorId, 'onStart(() => { result = memoryByte("missing", 1); });', options), /Unknown byte memory/);
  assert.throws(() => parseJavaScript(project, 'actors', actorId, 'onStart(() => { result = memoryByte("ram", 1.5); });', options), /integer/);
  assert.throws(() => parseJavaScript(project, 'actors', actorId, 'function __ctk_memoryByte_ram_v1() {} onStart(() => { result = memoryByte("ram", 1); });', options), /conflicts/);
});

test('dynamic sharded fill and overlapping copy preserve boundaries', () => {
  const { createStageProject } = require('../src/project/stage-project');
  const options = {byteMemories:[{name:'ram',size:10,shardSize:4}]};
  const config = {version:1,name:'Memory',compiler:options,scenes:[{name:'Scene',actors:[{name:'Actor',file:'actor.js'}]}]};
  const code = 'let cursor = 0; let temp = 0; function fill(a, n, v) { fillMemoryBytes("ram", a, n, v, cursor); } function copy(d, s, n) { copyMemoryBytes("ram", d, "ram", s, n, cursor, temp); } onStart(() => { fill(2, 5, 9); copy(3, 1, 4); });';
  const output = createStageProject(config, () => code);
  const actorId = Object.keys(output.theatre.actors)[0];
  const program = parseJavaScript(output, 'actors', actorId, code, options);
  const [fill, copy] = program.entities[0].functions;
  let lists = [[0,1,2,3],[4,5,6,7],[8,9]], vars = {cursor:0,temp:0}, params = {};
  const evaluate = node => {
    if (node.type === 'number') return node.value;
    if (node.type === 'parameter') return params[node.name];
    if (node.type === 'variable') return vars[node.name];
    if (node.type === 'listValue') return lists[Number(node.variableId.at(-1))][evaluate(node.index)-1];
    if (node.type === 'binary') return node.operator === 'ADD' ? evaluate(node.left)+evaluate(node.right) : evaluate(node.left)-evaluate(node.right);
    if (node.type === 'compare') return ({GTE:(a,b)=>a>=b,LTE:(a,b)=>a<=b,LT:(a,b)=>a<b,GT:(a,b)=>a>b})[node.operator](evaluate(node.left),evaluate(node.right));
    throw new Error(`Unexpected ${node.type}`);
  };
  const execute = body => body.forEach(node => {
    if (node.type === 'if') execute(evaluate(node.test) ? node.then : node.else || []);
    else if (node.type === 'set') vars[node.name] = evaluate(node.value);
    else if (node.type === 'change') vars[node.name] += evaluate(node.value);
    else if (node.type === 'repeat') { const times = evaluate(node.times); for (let i=0; i<times; i++) execute(node.body); }
    else if (node.type === 'replaceListItem') lists[Number(node.list.variableId.at(-1))][evaluate(node.index)-1] = evaluate(node.value);
    else throw new Error(`Unexpected ${node.type}`);
  });
  params={a:2,n:5,v:99}; execute(fill.body); assert.deepEqual(lists.flat(), [0,1,99,99,99,99,99,7,8,9]);
  lists=[[0,1,2,3],[4,5,6,7],[8,9]]; params={d:3,s:1,n:6}; execute(copy.body); assert.deepEqual(lists.flat(), [0,1,2,1,2,3,4,5,6,9]);
  lists=[[0,1,2,3],[4,5,6,7],[8,9]]; params={d:1,s:3,n:6}; execute(copy.body); assert.deepEqual(lists.flat(), [0,3,4,5,6,7,8,7,8,9]);
  lists=[[0,1,2,3],[4,5,6,7],[8,9]]; params={d:8,s:0,n:3}; execute(copy.body); assert.deepEqual(lists.flat(), [0,1,2,3,4,5,6,7,8,9]);
  assert.throws(() => parseJavaScript(output, 'actors', actorId, 'let cursor = 0; function f(a,n) { copyMemoryBytes("ram",a,"ram",a,n,cursor,cursor); }', options), /distinct scratch/);
});

test('imported work projects apply compiler options without mutating their template', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { compileWorkFile } = require('../src/project/work-project');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ctk-options-'));
  try {
    const template = JSON.stringify(project());
    fs.writeFileSync(path.join(root, 'template.bcm4'), template);
    fs.writeFileSync(path.join(root, 'actor.js'), 'onStart(() => { score = bitAnd8(1, 2); });');
    const config = {format:'kitten4-project', template:'template.bcm4', compiler:{lookupTables:false}, entities:[{kind:'actors',id:'actor',mode:'code',file:'actor.js'}]};
    const work = path.join(root, 'work.json');
    fs.writeFileSync(work, JSON.stringify(config));
    assert.throws(() => compileWorkFile(work), /lookup tables are disabled/);
    assert.equal(fs.readFileSync(path.join(root, 'template.bcm4'), 'utf8'), template);
    config.compiler.lookupTables = true;
    fs.writeFileSync(work, JSON.stringify(config));
    assert.ok(compileWorkFile(work).variables.__ctk_bit8_table_v1);
  } finally {
    fs.rmSync(root, {recursive:true, force:true});
  }
});

test('16-bit bitwise functions combine byte lookups and reject unstable inputs', () => {
  const p = project();
  const source = parseJavaScript(p, 'actors', 'actor', 'function compute(a, b) { score = bitAnd16(a, b); score = bitOr16(a, b); score = bitXor16(a, b); } onStart(() => { compute(score, i); });');
  const table = source.variables.find(v => v.id === '__ctk_bit8_table_v1').initial;
  const expressions = source.entities[0].functions[0].body.map(statement => statement.value);
  let a = 0, b = 0;
  const evaluate = node => {
    if (node.type === 'number') return node.value;
    if (node.type === 'parameter') return node.name === 'a' ? a : b;
    if (node.type === 'listValue') return table[evaluate(node.index) - 1];
    if (node.type === 'modulo') return evaluate(node.left) % evaluate(node.right);
    if (node.type === 'mathRound') return Math.floor(evaluate(node.value));
    if (node.type === 'binary') return ({ADD:(x,y)=>x+y,MULTIPLY:(x,y)=>x*y,DIVIDE:(x,y)=>x/y})[node.operator](evaluate(node.left), evaluate(node.right));
    throw new Error(`Unexpected ${node.type}`);
  };
  for (a = 0; a < 65536; a++) {
    b = (a * 251 + 0x8101) & 65535;
    assert.equal(evaluate(expressions[0]), a & b);
    assert.equal(evaluate(expressions[1]), a | b);
    assert.equal(evaluate(expressions[2]), a ^ b);
  }
  const output = compileSource(p, source, {scoped:true});
  assert.equal(Object.values(output.theatre.actors.actor.block_data_json.blocks).filter(block => block.type === 'lists_get_value').length, 6);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = bitAnd16(score, 1); });'), /immutable function parameter/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = bitAnd16(random(0, 65535), 1); });'), /immutable function parameter/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = bitAnd16(65536, 1); });'), /0–65535/);
});

test('32-bit bitwise operations combine four byte lookups with unsigned results', () => {
  const p = project();
  const source = parseJavaScript(p, 'actors', 'actor', 'function compute(a, b) { score = bitAnd32(a, b); score = bitOr32(a, b); score = bitXor32(a, b); } onStart(() => { compute(score, i); });');
  const table = source.variables.find(v => v.id === '__ctk_bit8_table_v1').initial;
  const expressions = source.entities[0].functions[0].body.map(statement => statement.value);
  let a = 0, b = 0;
  const evaluate = node => {
    if (node.type === 'number') return node.value;
    if (node.type === 'parameter') return node.name === 'a' ? a : b;
    if (node.type === 'listValue') return table[evaluate(node.index) - 1];
    if (node.type === 'modulo') return evaluate(node.left) % evaluate(node.right);
    if (node.type === 'mathRound') return Math.floor(evaluate(node.value));
    if (node.type === 'binary') return ({ADD:(x,y)=>x+y,MULTIPLY:(x,y)=>x*y,DIVIDE:(x,y)=>x/y})[node.operator](evaluate(node.left), evaluate(node.right));
    throw new Error(`Unexpected ${node.type}`);
  };
  let state = 0x12345678;
  for (let i = 0; i < 10000; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0; a = state;
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0; b = state;
    assert.equal(evaluate(expressions[0]), (a & b) >>> 0);
    assert.equal(evaluate(expressions[1]), (a | b) >>> 0);
    assert.equal(evaluate(expressions[2]), (a ^ b) >>> 0);
  }
  const output = compileSource(p, source, {scoped:true});
  assert.equal(Object.values(output.theatre.actors.actor.block_data_json.blocks).filter(block => block.type === 'lists_get_value').length, 12);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = bitAnd32(random(0, 10), 1); });'), /immutable function parameter/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = bitOr32(4294967296, 1); });'), /0–4294967295/);
});

test('optional native return helper evaluates dynamic 32-bit operands once', () => {
  const p = project();
  const options = {nativeReturnFunctions:true};
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = bitAnd32(random(0, 100), random(0, 100)); score = bitAnd32(score, 7); });', options);
  assert.equal(source.entities[0].functions.filter(fn => fn.name === '__ctk_bitAnd32_v1').length, 1);
  const output = compileSource(p, source, {scoped:true});
  const blocks = Object.values(output.theatre.actors.actor.block_data_json.blocks);
  assert.equal(blocks.filter(block => block.type === 'random').length, 2);
  assert.equal(blocks.filter(block => block.type === 'procedures_2_callreturn').length, 2);
  assert.equal(blocks.filter(block => block.type === 'procedures_2_return_value').length, 1);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'function __ctk_bitAnd32_v1() {} onStart(() => { score = bitAnd32(score, 1); });', options), /conflicts/);
});

test('16-bit dynamic shifts match unsigned word results across all inputs', () => {
  const p = project();
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = shiftLeft16(score, i); score = shiftRight16(score, i); });');
  const [left, right] = source.entities[0].scripts[0].body.map(statement => statement.value);
  let word = 0, count = 0;
  const evaluate = node => {
    if (node.type === 'number') return node.value;
    if (node.type === 'variable') return node.name === 'score' ? word : count;
    if (node.type === 'mathRound') return Math.floor(evaluate(node.value));
    if (node.type === 'modulo') return evaluate(node.left) % evaluate(node.right);
    if (node.type === 'binary') return ({MULTIPLY:(a,b)=>a*b,DIVIDE:(a,b)=>a/b,POWER:(a,b)=>a**b})[node.operator](evaluate(node.left), evaluate(node.right));
    throw new Error(`Unexpected ${node.type}`);
  };
  for (count = 0; count < 16; count++) for (word = 0; word < 65536; word++) {
    assert.equal(evaluate(left), (word << count) & 65535);
    assert.equal(evaluate(right), word >>> count);
  }
});

test('zero-based list indexing reads and writes a uniquely named accessible list', () => {
  const p = project();
  p.variables.memory = { id:'memory', name:'memory', type:'list', is_global:true, value:[10,20] };
  p.variable_order.push('memory');
  const program = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = memory[0]; memory[i] = score + 1; });');
  const [read, write] = program.entities[0].scripts[0].body;
  assert.equal(read.value.type, 'listValue');
  assert.equal(read.value.variableId, 'memory');
  assert.equal(read.value.index.left.value, 0);
  assert.equal(read.value.index.right.value, 1);
  assert.equal(write.type, 'replaceListItem');
  assert.equal(write.list.variableId, 'memory');
  assert.equal(write.index.right.value, 1);
  const output = compileSource(p, program, { scoped:true });
  const types = Object.values(output.theatre.actors.actor.block_data_json.blocks).map(block => block.type);
  assert.ok(types.includes('lists_get_value'));
  assert.ok(types.includes('lists_replace'));
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = memory[-1]; });'), /non-negative integer/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { memory[0] += 1; });'), /supports only =/);
  p.variables.other = { id:'other', name:'memory', type:'list', is_global:true, value:[] };
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = memory[0]; });'), /Ambiguous list name/);
});

test('fixed byte operations generate bounded fills and memmove ordering', () => {
  const p = project();
  p.variables.memory = {id:'memory', name:'memory', is_global:true, type:'list', value:[0,1,2,3,4,5]};
  p.variable_order.push('memory');
  const compile = code => parseJavaScript(p, 'actors', 'actor', `onStart(() => { ${code} });`);
  const run = program => {
    const bytes = p.variables.memory.value.slice();
    for (const item of program.entities[0].scripts[0].body) {
      bytes[item.index.value - 1] = item.value.type === 'number' ? item.value.value : bytes[item.value.index.value - 1];
    }
    return bytes;
  };
  assert.deepEqual(run(compile('fillBytes(listRef("memory"), 1, 3, 255);')), [0,255,255,255,4,5]);
  const right = compile('copyBytes(listRef("memory"), 2, listRef("memory"), 0, 4);');
  assert.deepEqual(run(right), [0,1,0,1,2,3]);
  assert.deepEqual(run(compile('copyBytes(listRef("memory"), 0, listRef("memory"), 2, 4);')), [2,3,4,5,4,5]);
  const output = compileSource(p, right, {scoped:true});
  const blocks = Object.values(output.theatre.actors.actor.block_data_json.blocks);
  assert.equal(blocks.filter(block => block.type === 'lists_replace').length, 4);
  assert.equal(blocks.filter(block => block.type === 'lists_get_value').length, 4);
  assert.throws(() => compile('fillBytes(listRef("memory"), 4, 3, 1);'), /range exceeds/);
  assert.throws(() => compile('fillBytes(listRef("memory"), 0, 257, 1);'), /count must be/);
  assert.throws(() => compile('fillBytes(listRef("memory"), score, 2, 1);'), /integer literal/);
  assert.throws(() => compile('fillBytes(listRef("memory"), 0, 2, 256);'), /value must be/);
  assert.throws(() => compile('fillBytes(listRef("memory"), 0, 2, score);'), /value must be/);
  const parameterFill = parseJavaScript(p, 'actors', 'actor', 'function clearByte(v) { fillBytes(listRef("memory"), 0, 3, v); } onStart(() => { clearByte(score); });');
  assert.deepEqual(parameterFill.entities[0].functions[0].body.map(item => item.value.type), ['parameter', 'parameter', 'parameter']);
  const compiledFill = compileSource(p, parameterFill, {scoped:true});
  assert.equal(Object.values(compiledFill.theatre.actors.actor.block_data_json.blocks).filter(block => block.type === 'lists_replace').length, 3);
});

test('JavaScript preserves existing null scalar values when compiling scoped changes', () => {
  const p = project(); p.variables.score.value = null;
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = 2; });');
  assert.equal(source.variables.find(v => v.id === 'score').initial, null);
  assert.deepEqual(compileSource(p, source, { scoped: true }).variables, p.variables);
});

test('JavaScript maps events, variables, functions and control flow to editable blocks', () => {
  const template = project();
  const js = `function add(n) { score += n; }\nonStart(() => { i = 3; repeat(2, () => { add(i * 2); }); if (score > 1) { moveTo(10, score); } else { penUp(); } });\nonClick(() => { wait(0.5); });`;
  const source = parseJavaScript(template, 'actors', 'actor', js);
  const output = compileSource(template, source, { scoped: true });
  assert.deepEqual(output.theatre.actors.other, template.theatre.actors.other);
  assert.deepEqual(output.variables, template.variables);
  const roundtrip = decompileEntity(output, 'actors', 'actor');
  assert.deepEqual(roundtrip, source);
  assert.ok(Object.values(output.theatre.actors.actor.block_data_json.blocks).some(block => block.type === 'procedures_2_callnoreturn'));
});

test('supports explicit local variable IDs and reports line and column for unsupported code', () => {
  const p = project(); p.variables.collision = { id: 'collision', name: 'i', is_global: true, type: 'any', value: 0 };
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => {\n i = 1;\n});'), /2:2: Ambiguous variable i/);
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { setVar("local", getVar("local") + 1); });');
  const output = compileSource(p, source, { scoped: true });
  assert.equal(Object.values(output.theatre.actors.actor.block_data_json.blocks).find(block => block.type === 'variables_set').fields.VAR, 'local');
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => {\n while (true) {}\n});'), /2:2: Unsupported statement/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { if (score === 1) {} });'), /Unsupported expression/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = score && i; });'), /Unsupported expression/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'function f(wait) { wait(1); }'), /cannot shadow/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'function score() {}'), /conflicting/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart?.(() => {});'), /Expected onStart/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { if (3) {} });'), /Conditions require a comparison/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { if ((score > 0) && 1) {} });'), /Conditions require a comparison/);
  const booleanSource = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { if (equals(score, 1) || score > 2) { penUp(); } });');
  assert.equal(booleanSource.entities[0].scripts[0].body[0].else[0].test.type, 'compare');
});

test('unsupported syntax diagnostics identify the construct and suggest alternatives', () => {
  const p = project();
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => {\n while (true) {}\n});'), /2:2: Unsupported statement \(WhileStatement\).*repeatUntil/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = score === 1; });'), /Unsupported expression \(BinaryExpression\).*===.*equals/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = score > 1 ? 1 : 0; });'), /ConditionalExpression.*if\/else/);
});

test('keyboard and mouse sensors compile as boolean conditions', () => {
  const p = project();
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { if (keyPressed("87") && touchingMouse()) { changeY(3); } if (mouseDown() || mouseClick()) { penDown(); } });');
  const result = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { if (keyPressed("W")) {} });'), /Unsupported expression/);
});

test('random and trigonometric expressions compile to native blocks', () => {
  const p = project();
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = random(1, 10) + sin(30) + cos(60); });');
  const result = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = unknownTrig(1); });'), /Unsupported expression/);
});

test('variable visibility uses an existing scalar variable ID', () => {
  const p = project();
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { showVar("score"); hideVar("score"); });');
  const result = compileSource(p, source, { scoped: true });
  const visibility = Object.values(result.theatre.actors.actor.block_data_json.blocks).filter(block => block.type === 'show_hide_variable');
  assert.deepEqual(visibility.map(block => block.fields.FUNC), ['show', 'hide']);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { showVar("missing"); });'), /Unknown scalar variable ID/);
});

test('text, ask, answers and actor costumes compile with validation', () => {
  const p = project(); p.theatre.actors.actor.styles = ['style'];
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { ask(joinText("hello ", username())); setVar("score", answer()); setCostume("style"); nextCostume(); });');
  const result = compileSource(p, source, { scoped: true });
  const types = Object.values(result.theatre.actors.actor.block_data_json.blocks).map(block => block.type);
  for (const type of ['text', 'text_join', 'username_get', 'get_answer', 'self_ask', 'set_costume', 'self_prev_next_style']) assert.ok(types.includes(type));
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { setCostume("missing"); });'), /Unknown costume/);
  assert.throws(() => parseJavaScript(p, 'scenes', 'scene', 'onStart(() => { nextCostume(); });'), /requires an actor/);
  assert.throws(() => parseJavaScript(p, 'scenes', 'scene', 'onStart(() => { setCostume("style"); });'), /requires an actor/);
});

test('cloud APIs require matching existing cloud types and compile expressions', () => {
  const p = project(); p.cloud_variables = { score: { type: 'private' }, chat: { type: 'public_list' } };
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { setCloud("score", cloudValue("score") + 1); appendCloudList("chat", username()); deleteCloudList("chat", cloudListLength("chat")); });');
  const result = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { setCloud("chat", 1); });'), /existing private,public cloud ID/);
});

test('ranking, cloud list visibility and verified effect/fill controls compile', () => {
  const p = project(); p.cloud_variables = { score: { type: 'private' }, chat: { type: 'public_list' } };
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { showRanking("score"); hideRanking(); showCloudList("chat"); hideCloudList("chat"); setEffect("2", 80); setFillColor("#3BCD00"); });');
  const result = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { setEffect("8", 80); });'), /Unsupported call/);
});

test('clone start and actor clone calls use known actor IDs', () => {
  const p = project();
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { cloneActor("actor"); }); onCloneStart(() => { changeX(30); });');
  const result = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { cloneActor("missing"); });'), /Unknown actor/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { cloneActor("other"); });'), /another scene/);
  assert.throws(() => parseJavaScript(p, 'scenes', 'scene', 'onCloneStart(() => {});'), /requires an actor/);
});

test('warp, sampled self attributes and terminal stop compile without changing DSL semantics', () => {
  const p = project();
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { warp(() => { moveTo(selfAttribute("0"), selfAttribute("1")); }); stop("2"); });');
  const output = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(output, 'actors', 'actor'), source);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = selfAttribute("9"); });'), /Unsupported expression/);
  assert.throws(() => compileSource(p, parseJavaScript(p, 'actors', 'actor', 'onStart(() => { stop("1"); penUp(); });'), { scoped: true }), /Stop must be the final/);
});

test('JavaScript CLI writes a scoped project and refuses overwriting', () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const { spawnSync } = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kitten-js-'));
  try {
    const template = path.join(dir, 'template.bcm4'), js = path.join(dir, 'input.js'), output = path.join(dir, 'output.bcm4');
    fs.writeFileSync(template, JSON.stringify(project()));
    fs.writeFileSync(js, 'onStart(() => { score = 7; });');
    const run = () => spawnSync(process.execPath, [path.join(__dirname, '../src/cli/javascript-source-cli.js'), '--bcm4', template, 'actors', 'actor', js, output], { encoding: 'utf8' });
    assert.equal(run().status, 0);
    const result = JSON.parse(fs.readFileSync(output, 'utf8'));
    assert.equal(decompileEntity(result, 'actors', 'actor').entities[0].scripts[0].body[0].value.value, 7);
    assert.notEqual(run().status, 0);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('supports declarations, message events and migrated movement and pen APIs', () => {
  const p = project();
  const code = `let extra = 4; onMessage("go", () => { changeX(extra); changeY(1); moveSteps(modulo(7, 3)); turn(15); setPenColor("#3BCD00"); });`;
  const source = parseJavaScript(p, 'actors', 'actor', code);
  const output = compileSource(p, source, { scoped: true });
  assert.equal(Object.values(output.variables).find(v => v.name === 'extra').value, 4);
  const types = Object.values(output.theatre.actors.actor.block_data_json.blocks).map(b => b.type);
  for (const type of ['self_listen', 'self_change_coordinate', 'self_go_forward', 'math_modulo', 'self_rotate', 'self_set_pen_color']) assert.ok(types.includes(type));
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'let i = 0;'), /non-global template variable/);
});

test('new variables and messages update native order and owning scene registry', () => {
  const p = project();
  p.variable_order = ['score', 'local'];
  p.theatre.scenes.scene = { block_data_json: { blocks: {}, connections: {}, comments: {} } };
  p.theatre.actors.actor.scene = 'scene';
  p.broadcasts = { scene: ['existing'] };
  const source = parseJavaScript(p, 'actors', 'actor', 'let created = 3; onMessage("new", () => { created += 1; broadcastAndWait("new"); });');
  const result = compileSource(p, source, { scoped: true });
  const created = Object.values(result.variables).find(v => v.name === 'created');
  assert.deepEqual(result.variable_order, ['score', 'local', created.id]);
  assert.deepEqual(result.broadcasts.scene, ['existing', 'new']);
  assert.deepEqual(p.broadcasts.scene, ['existing']);
  p.theatre.actors.actor.scene = 'missing';
  assert.throws(() => compileSource(p, source, { scoped: true }), /Cannot register message/);
  const missingOrder = project(); delete missingOrder.variable_order;
  assert.throws(() => compileSource(missingOrder, parseJavaScript(missingOrder, 'actors', 'actor', 'let created = 1;'), { scoped: true }), /variable_order must be an array/);
  const missingBroadcasts = project(); delete missingBroadcasts.broadcasts;
  assert.throws(() => compileSource(missingBroadcasts, parseJavaScript(missingBroadcasts, 'actors', 'actor', 'onMessage("new", () => {});'), { scoped: true }), /broadcasts registry is required/);
});

test('list APIs resolve global lists by ID and create connected list blocks', () => {
  const p = project();
  p.variables.list = { id: 'list', name: 'items', is_global: true, type: 'list', value: [] };
  const code = 'onStart(() => { appendList("list", 3); insertList("list", 1, listLength("list")); score = listItem("list", 1); deleteListItem("list", 1); clearList("list"); });';
  const source = parseJavaScript(p, 'actors', 'actor', code);
  const output = compileSource(p, source, { scoped: true });
  const types = Object.values(output.theatre.actors.actor.block_data_json.blocks).map(b => b.type);
  for (const type of ['lists_append', 'lists_insert_value', 'lists_length', 'lists_get_value', 'lists_delete']) assert.ok(types.includes(type));
  assert.doesNotThrow(() => decompileEntity(output, 'actors', 'actor'));
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { clearList("missing"); });'), /Unknown global list ID/);
});

test('backdrop events, scene switches and broadcasts compile and validate scene IDs', () => {
  const p = project();
  p.theatre.scenes.scene = { block_data_json: { blocks: {}, connections: {}, comments: {} } };
  const source = parseJavaScript(p, 'actors', 'actor', 'onBackdropChange("scene", () => { broadcastAndWait("go & wait"); switchScreen("scene"); });');
  const output = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(output, 'actors', 'actor'), source);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { switchScreen("missing"); });'), /Unknown scene missing/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onBackdropChange("missing", () => {});'), /Unknown scene missing/);
});

test('logical conditions preserve short-circuit order around list reads', () => {
  const p = project(); p.variables.list = { id: 'list', name: 'items', type: 'list', is_global: true, value: [] };
  const code = 'onStart(() => { if (listLength("list") > 0 && equals(listItem("list", 1), 3)) { penDown(); } else { penUp(); } });';
  const source = parseJavaScript(p, 'actors', 'actor', code);
  const first = source.entities[0].scripts[0].body[0];
  assert.equal(first.test.left.type, 'listLength');
  assert.equal(first.then[0].test.left.type, 'listValue');
  assert.equal(first.else[0].type, 'penUp');
  const output = compileSource(p, source, { scoped: true });
  const decoded = decompileEntity(output, 'actors', 'actor').entities[0].scripts[0].body[0];
  assert.equal(decoded.test.left.type, 'listLength');
  assert.equal(decoded.then[0].test.left.type, 'listValue');
  assert.equal(decoded.else[0].type, 'penUp');
  const or = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { if (score > 0 || equals(listItem("list", 1), 3)) { penDown(); } });');
  assert.equal(or.entities[0].scripts[0].body[0].else[0].test.left.type, 'listValue');
});

test('mixed logical conditions execute one branch with JavaScript short-circuit order', () => {
  const p = project();
  for (const condition of [
    '(keyPressed("1") && keyPressed("2")) || keyPressed("3")',
    'keyPressed("1") && (keyPressed("2") || keyPressed("3"))'
  ]) {
    const source = parseJavaScript(p, 'actors', 'actor', `onStart(() => { if (${condition}) { penDown(); } else { penUp(); } });`);
    const root = source.entities[0].scripts[0].body[0];
    for (let bits = 0; bits < 8; bits++) {
      const values = [!!(bits & 1), !!(bits & 2), !!(bits & 4)];
      const actualOrder = [], expectedOrder = [], actions = [];
      const key = (index, order) => { order.push(String(index + 1)); return values[index]; };
      const [a, b, c] = [0, 1, 2].map(index => () => key(index, expectedOrder));
      const wanted = condition.startsWith('(') ? (a() && b()) || c() : a() && (b() || c());
      const run = statements => { for (const statement of statements) {
        if (statement.type === 'if') run(key(Number(statement.test.key) - 1, actualOrder) ? statement.then : statement.else || []);
        else actions.push(statement.type);
      } };
      run([root]);
      assert.equal(actions.length, 1);
      assert.equal(actions[0], wanted ? 'penDown' : 'penUp');
      assert.deepEqual(actualOrder, expectedOrder);
    }
  }
  const oversized = Array(258).fill('keyPressed("1")').join(' && ');
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', `onStart(() => { if (${oversized}) {} });`), /Condition is too complex/);
});

test('rejects known text concatenation and inherited object names as actions', () => {
  const p = project();
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = "x" + 1; });'), /Text concatenation with \+ is unsupported/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = username() + "x"; });'), /Text concatenation with \+ is unsupported/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = answer() + 1; });'), /Text concatenation with \+ is unsupported/);
  for (const call of ['toString()', 'constructor(1)', 'valueOf()']) assert.throws(() => parseJavaScript(p, 'actors', 'actor', `onStart(() => { ${call}; });`), /Unsupported call/);
  const source = parseJavaScript(p, 'actors', 'actor', 'function toString() { penUp(); } onStart(() => { toString(); });');
  assert.doesNotThrow(() => compileSource(p, source, { scoped: true }));
});

test('rejects statically nonfinite repeat counts that could loop forever', () => {
  const p = project();
  for (const count of ['1 / 0', '0 / 0', '(1e308 * 1e308)']) assert.throws(() => parseJavaScript(p, 'actors', 'actor', `onStart(() => { repeat(${count}, () => { penUp(); }); });`), /Repeat count must not be NaN or infinite/);
  assert.doesNotThrow(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { repeat(score, () => { penUp(); }); });'));
});

test('mouse coordinates compile to native blocks and round trip', () => {
  const p = project();
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { moveTo(mouseX(), mouseY()); });');
  const result = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  assert.deepEqual(Object.values(result.theatre.actors.actor.block_data_json.blocks).filter(b => b.type === 'get_mouse_info').map(b => b.fields.position).sort(), ['x', 'y']);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = mouseX(1); });'), /Unsupported expression/);
});

test('face recognition blocks compile and decompile with their native types', () => {
  const p = project();
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { captureFace(); score = faceAge(); ask(joinText(faceEmotion(), faceShape())); });');
  const result = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  const types = Object.values(result.theatre.actors.actor.block_data_json.blocks).map(b => b.type);
  for (const type of ['capture_or_upload_face_pic', 'get_face_age', 'get_emotion_result', 'get_face_shape_result']) assert.ok(types.includes(type));
});

test('face predicates validate options and round trip through native blocks', () => {
  const p = project();
  const text = 'onStart(() => { if (faceEmotionIs("happy") && faceShapeIs("round")) { score = 1; } if (faceGenderIs("male") || faceGlassesIs("none")) { score = 2; } });';
  const source = parseJavaScript(p, 'actors', 'actor', text);
  const result = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  const types = Object.values(result.theatre.actors.actor.block_data_json.blocks).map(b => b.type);
  for (const type of ['get_emotion', 'get_face_shape', 'get_gender', 'get_glasses']) assert.ok(types.includes(type));
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { if (faceEmotionIs("wrong")) {} });'), /Invalid faceEmotionIs option/);
});

test('camera controls and motion sensor validate and round trip', () => {
  const p = project();
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { cameraOn(); cameraOpacity(50); score = cameraMotion("stage", "motion"); score = cameraMotion("__self", "direction"); cameraOff(); });');
  const result = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { score = cameraMotion("stage", "bad"); });'), /cameraMotion requires/);
});

test('camera data permits another actor in the current scene only', () => {
 const p=project(); p.theatre.actors.other.scene='scene';
 const source=parseJavaScript(p,'actors','actor','onStart(() => { score = cameraMotion("other", "motion"); });');
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
 p.theatre.actors.other.scene='another';
 assert.throws(()=>parseJavaScript(p,'actors','actor','onStart(() => { score = cameraMotion("other", "motion"); });'),/valid target/);
});
