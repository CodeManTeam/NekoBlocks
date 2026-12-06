const { validCameraTarget } = require('../shared/camera-target');
const {
  validCollisionTarget,
  validActorAttribute,
} = require('../shared/sensing-targets');
const { extensions, runHook } = require('../blocks/block-extensions');
const { FACE_PREDICATES } = require('../shared/face-predicates');
const acorn = require('acorn');
const { lowerOop } = require('./oop-lowering');
const { createVariableResolver } = require('./javascript-variables');
const { collectDeclarations } = require('./javascript-declarations');
const { createHash } = require('node:crypto');

function parseJavaScript(project, kind, entityId, text, options = {}) {
  const parsePlain = (p, k, id, source) => parsePlainJavaScript(p, k, id, source, options);
  return (
    lowerOop(project, kind, entityId, text, parsePlain) ??
    parsePlain(project, kind, entityId, text)
  );
}

function parsePlainJavaScript(project, kind, entityId, text, options = {}) {
  const entity = project.theatre?.[kind]?.[entityId];
  if (!entity || !['actors', 'scenes'].includes(kind))
    throw new Error(`Unknown entity ${kind}/${entityId}`);
  let ast;
  try {
    ast = acorn.parse(text, { ecmaVersion: 2022, locations: true });
  } catch (error) {
    throw new Error(
      `${error.loc?.line || 1}:${(error.loc?.column || 0) + 1}: ${error.message}`,
    );
  }
  const fail = (node, message) => {
    throw new Error(
      `${node.loc.start.line}:${node.loc.start.column + 1}: ${message}`,
    );
  };
  const { variables, byName, refId, listId, ref } = createVariableResolver(
    project,
    entityId,
    ast,
    fail,
  );
  const cloudId = (node, type) => {
    if (
      node?.type !== 'Literal' ||
      typeof node.value !== 'string' ||
      !(Array.isArray(type) ? type : [type]).includes(
        project.cloud_variables?.[node.value]?.type,
      )
    )
      fail(node || ast, `Expected an existing ${type} cloud ID`);
    return node.value;
  };
  const isBooleanExpression = (value) =>
    !!value &&
    [
      'compare',
      'keyPressed',
      'touchingMouse',
      'collision',
      'touchingColor',
      'mouse',
      ...Object.keys(FACE_PREDICATES),
      ...extensions.flatMap((e) => e.booleanTypes || []),
    ].includes(value.type);
  const functions = collectDeclarations(ast, variables, byName, fail);
  const generatedReturnFunctions = new Map();
  if (options.functionLocals === true) {
    for (const [name, fn] of functions) {
      fn.locals = new Map();
      for (const statement of fn.node.body.body) if (statement.type === 'VariableDeclaration') {
        if (!['let', 'const'].includes(statement.kind)) fail(statement, 'Function locals require let or const');
        for (const declaration of statement.declarations) {
          const local = declaration.id.name;
          if (declaration.id.type !== 'Identifier' || !declaration.init || fn.params.includes(local) || fn.locals.has(local) || functions.has(local) || functions.reserved.has(local) || byName.has(local))
            fail(declaration, 'Function local requires an initializer and a unique name that does not shadow a variable or API');
          const digest = createHash('sha256').update(JSON.stringify([kind, entityId, name, local])).digest('hex').slice(0, 24);
          const id = `__ctk_local_${digest}`;
          const marker = {version:1, kind:'functionLocal', entityKind:kind, entityId, functionName:name, localName:local};
          const existing = project.variables?.[id];
          const matches = byName.get(id) || [];
          if (existing) {
            if (existing.id !== id || existing.name !== id || existing.type !== 'any' || existing.is_global !== true || JSON.stringify(existing.__ctk_generated) !== JSON.stringify(marker) || matches.length !== 1 || matches[0].id !== id || !Array.isArray(project.variable_order) || project.variable_order.filter(item => item === id).length !== 1) fail(declaration, `Generated function local conflicts with existing data: ${id}`);
          } else {
            if (matches.length) fail(declaration, `Generated function local conflicts with existing data: ${id}`);
            const variable = {id, name:id, global:true, initial:0, generated:marker};
            variables.push(variable); byName.set(id, [variable]);
          }
          fn.locals.set(local, {name:id, variableId:id, constant:statement.kind === 'const', declaration});
        }
      }
    }
    const edges = new Map();
    for (const [name, fn] of functions) {
      const calls = new Set();
      const walk = node => {
        if (!node || typeof node !== 'object') return;
        if (node.type === 'CallExpression' && node.callee?.type === 'Identifier' && functions.has(node.callee.name)) calls.add(node.callee.name);
        for (const [key, value] of Object.entries(node)) if (key !== 'loc') Array.isArray(value) ? value.forEach(walk) : walk(value);
      };
      walk(fn.node.body); edges.set(name, calls);
    }
    for (const [name, fn] of functions) if (fn.locals.size) {
      const visits = new Set();
      const cyclic = current => {
        if (current === name) return true;
        if (visits.has(current)) return false;
        visits.add(current);
        return [...edges.get(current)].some(cyclic);
      };
      if ([...edges.get(name)].some(cyclic)) fail(fn.node, `Function ${name} uses shared locals and cannot be recursive`);
    }
  }
  if (options.nativeReturnFunctions === true) {
    const containsReturn = node => {
      if (!node || typeof node !== 'object') return false;
      if (node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression') return false;
      if (node.type === 'ReturnStatement') return true;
      return Object.entries(node).some(([key, value]) => key !== 'loc' && (Array.isArray(value) ? value.some(containsReturn) : value && typeof value === 'object' && containsReturn(value)));
    };
    const alwaysReturns = node => {
      if (!node) return false;
      if (node.type === 'ReturnStatement') return !!node.argument;
      if (node.type === 'BlockStatement') return node.body.length > 0 && alwaysReturns(node.body.at(-1));
      if (node.type === 'IfStatement') return !!node.alternate && alwaysReturns(node.consequent) && alwaysReturns(node.alternate);
      return false;
    };
    for (const [name, fn] of functions) if (containsReturn(fn.node.body)) {
      if (!alwaysReturns(fn.node.body)) fail(fn.node, `Native return function ${name} must return a value on every path`);
      fn.returnsValue = true;
    }
  }
  // Inline only expressions that evaluate each argument once and in order.
  const inlineFunctions = new Map();
  for (const [name, fn] of functions) {
    if (fn.returnsValue) continue;
    const statements = fn.node.body.body;
    if (statements.length !== 1 || statements[0].type !== 'ReturnStatement') continue;
    if (options.inlineNumericFunctions === false) fail(statements[0], 'Inline numeric functions are disabled by compiler options');
    const used = [];
    const inspect = node => {
      if (!node) return false;
      if (node.type === 'Literal') return typeof node.value === 'number' && Number.isFinite(node.value);
      if (node.type === 'Identifier' && fn.params.includes(node.name)) { used.push(node.name); return true; }
      if (node === statements[0].argument && node.type === 'MemberExpression' && node.computed && !node.optional && node.object.type === 'Identifier' && fn.params.length === 1) {
        const matches = byName.get(node.object.name) || [];
        if (fn.params.includes(node.object.name) || functions.has(node.object.name) || matches.length !== 1 || matches[0].kind !== 'list')
          fail(node.object, 'Inline list read requires a uniquely named accessible list');
        return inspect(node.property);
      }
      if (node.type === 'BinaryExpression' && ['+', '-', '*', '/', '%', '**'].includes(node.operator)) return inspect(node.left) && inspect(node.right);
      if (node.type === 'UnaryExpression' && node.operator === '-') return inspect(node.argument);
      return false;
    };
    if (!inspect(statements[0].argument) || used.length !== fn.params.length || used.some((value, index) => value !== fn.params[index]))
      fail(statements[0], `Inline return function ${name} requires arithmetic or a single list read and must use each parameter exactly once in declaration order`);
    inlineFunctions.set(name, { ...fn, result: statements[0].argument });
  }
  const bitTableId = '__ctk_bit8_table_v1';
  let bitTableReady = false;
  const parityTableId = '__ctk_even_parity8_v1';
  let parityTableReady = false;
  const ensureParityTable = (node) => {
    if (options.lookupTables === false) fail(node, 'Generated lookup tables are disabled by compiler options');
    if (parityTableReady) return;
    const table = Array.from({ length: 256 }, (_, value) => {
      let count = 0;
      for (let bits = value; bits; bits >>>= 1) count += bits & 1;
      return count % 2 === 0 ? 1 : 0;
    });
    const collisions = Object.entries(project.variables || {}).filter(([id, value]) => id === parityTableId || value.name === parityTableId);
    if (collisions.length && (collisions.length !== 1 || collisions[0][0] !== parityTableId || collisions[0][1].id !== parityTableId || collisions[0][1].name !== parityTableId || !collisions[0][1].is_global || collisions[0][1].type !== 'list' || JSON.stringify(collisions[0][1].value) !== JSON.stringify(table)))
      fail(node, `Generated parity table conflicts with existing data: ${parityTableId}`);
    if (!collisions.length && byName.has(parityTableId)) fail(node, `Generated parity table conflicts with existing data: ${parityTableId}`);
    if (!collisions.length) {
      const variable = { id: parityTableId, name: parityTableId, kind: 'list', global: true, initial: table };
      variables.push(variable);
      byName.set(parityTableId, [variable]);
    }
    parityTableReady = true;
  };
  const ensureBitTable = (node) => {
    if (options.lookupTables === false) fail(node, 'Generated lookup tables are disabled by compiler options');
    if (bitTableReady) return;
    const table = Array.from({ length: 65536 }, (_, i) => {
      const a = i >>> 8, b = i & 255;
      return (a & b) + (a | b) * 256 + (a ^ b) * 65536;
    });
    const existing = project.variables || {};
    const collisions = Object.entries(existing).filter(([id, value]) => id === bitTableId || value.name === bitTableId);
    if (collisions.length && (collisions.length !== 1 || collisions[0][0] !== bitTableId || collisions[0][1].id !== bitTableId || collisions[0][1].name !== bitTableId || !collisions[0][1].is_global || collisions[0][1].type !== 'list' || JSON.stringify(collisions[0][1].value) !== JSON.stringify(table)))
      fail(node, `Generated bitwise table conflicts with existing data: ${bitTableId}`);
    if (!collisions.length && byName.has(bitTableId)) fail(node, `Generated bitwise table conflicts with existing data: ${bitTableId}`);
    if (!collisions.length) {
      const variable = { id: bitTableId, name: bitTableId, kind: 'list', global: true, initial: table };
      variables.push(variable);
      byName.set(bitTableId, [variable]);
    }
    bitTableReady = true;
  };
  const indexedList = (node, scope) => {
    if (node.type !== 'MemberExpression' || !node.computed || node.optional || node.object.type !== 'Identifier')
      fail(node, 'List indexing requires a list name and a numeric index');
    if (scope.has(node.object.name) || functions.has(node.object.name))
      fail(node.object, 'List name is shadowed by a function or parameter');
    const matches = byName.get(node.object.name) || [];
    if (matches.length !== 1 || matches[0].kind !== 'list')
      fail(node.object, matches.length > 1 ? `Ambiguous list name ${node.object.name}; use listItem with a list ID` : `Unknown accessible list ${node.object.name}`);
    const index = expression(node.property, scope);
    if ((node.property.type === 'Literal' && (typeof node.property.value !== 'number' || !Number.isInteger(node.property.value) || node.property.value < 0)) ||
        (node.property.type === 'UnaryExpression' && node.property.operator === '-' && node.property.argument.type === 'Literal'))
      fail(node.property, 'List index must be a non-negative integer');
    if (['text', 'boolValue', 'compare'].includes(index.type))
      fail(node.property, 'List index must be numeric');
    return {
      list: { type: 'list', name: matches[0].name, variableId: matches[0].id },
      index: { type: 'binary', operator: 'ADD', left: index, right: { type: 'number', value: 1 } },
    };
  };
  const scalarRef = (node, scope, writing = false) => {
    const local = node?.type === 'Identifier' && scope.locals?.get(node.name);
    if (!local) return ref(node);
    if (!scope.activeLocals.has(node.name)) fail(node, `Function local ${node.name} used before initialization`);
    if (writing && local.constant) fail(node, `Cannot assign to const local ${node.name}`);
    return {name:local.name, variableId:local.variableId};
  };
  const expression = (node, scope) => {
    if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 'memoryByte') {
      if (options.nativeReturnFunctions !== true) fail(node, 'memoryByte requires compiler option nativeReturnFunctions');
      if (node.optional || node.arguments.length !== 2 || node.arguments.some(arg => arg.type === 'SpreadElement') || node.arguments[0].type !== 'Literal' || typeof node.arguments[0].value !== 'string')
        fail(node, 'memoryByte requires a literal memory name and an address');
      const memory = (options.byteMemories || []).find(item => item.name === node.arguments[0].value);
      if (!memory) fail(node.arguments[0], `Unknown byte memory ${node.arguments[0].value}`);
      const arg = node.arguments[1];
      if ((arg.type === 'Literal' && (typeof arg.value !== 'number' || !Number.isInteger(arg.value))) || (arg.type === 'UnaryExpression' && arg.operator === '-' && arg.argument.type === 'Literal' && typeof arg.argument.value !== 'number'))
        fail(arg, 'memoryByte address must be an integer');
      const actual = expression(arg, scope);
      if (['text', 'join', 'username', 'answer', 'boolValue', 'compare'].includes(actual.type)) fail(arg, 'memoryByte address must be an integer');
      const name = `__ctk_memoryByte_${memory.name}_v1`;
      if (functions.has(name) || byName.has(name)) fail(node, `Generated function conflicts with existing data: ${name}`);
      if (!generatedReturnFunctions.has(name)) {
        const address = {type:'parameter', name:'address'};
        const num = value => ({type:'number', value});
        const shardSize = memory.shardSize ?? 32768;
        const zero = () => ({type:'returnValue', value:num(0)});
        const tree = (first, end) => {
          if (end - first === 1) {
            const id = `__ctk_memory_${memory.name}_${first}`;
            return {type:'returnValue', value:{type:'listValue', name:id, variableId:id, mode:'first', index:{type:'binary', operator:'ADD', left:{type:'binary', operator:'MINUS', left:address, right:num(first * shardSize)}, right:num(1)}}};
          }
          const middle = Math.floor((first + end) / 2);
          return {type:'if', test:{type:'compare', operator:'LT', left:address, right:num(middle * shardSize)}, then:[tree(first, middle)], else:[tree(middle, end)]};
        };
        const guarded = {type:'if', test:{type:'compare', operator:'GTE', left:address, right:num(0)}, then:[{type:'if', test:{type:'compare', operator:'LT', left:address, right:num(memory.size)}, then:[tree(0, Math.ceil(memory.size / shardSize))], else:[zero()]}], else:[zero()]};
        generatedReturnFunctions.set(name, {name, parameters:['address'], returnsValue:true, body:[guarded]});
      }
      return {type:'callValue', name, parameters:['address'], args:[actual]};
    }
    if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && functions.get(node.callee.name)?.returnsValue) {
      const fn = functions.get(node.callee.name);
      if (node.optional || node.arguments.length !== fn.params.length || node.arguments.some(arg => arg.type === 'SpreadElement')) fail(node, `${node.callee.name} requires ${fn.params.length} arguments`);
      return {type:'callValue', name:node.callee.name, parameters:fn.params, args:node.arguments.map(arg => expression(arg, scope))};
    }
    if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && inlineFunctions.has(node.callee.name)) {
      const fn = inlineFunctions.get(node.callee.name);
      if (node.optional || node.arguments.length !== fn.params.length || node.arguments.some(arg => arg.type === 'SpreadElement'))
        fail(node, `${node.callee.name} requires ${fn.params.length} arguments`);
      const args = node.arguments.map(arg => expression(arg, scope));
      if (args.some(arg => ['text', 'join', 'username', 'answer', 'boolValue', 'compare'].includes(arg.type)))
        fail(node, `${node.callee.name} requires numeric arguments`);
      const expand = value => {
        if (value.type === 'Literal') return {type:'number', value:value.value};
        if (value.type === 'Identifier') return args[fn.params.indexOf(value.name)];
        if (value.type === 'MemberExpression') {
          const list = byName.get(value.object.name)[0];
          return {type:'listValue', name:list.name, variableId:list.id, mode:'first', index:{type:'binary', operator:'ADD', left:expand(value.property), right:{type:'number', value:1}}};
        }
        if (value.type === 'UnaryExpression') return {type:'binary', operator:'MULTIPLY', left:{type:'number', value:-1}, right:expand(value.argument)};
        if (value.operator === '%') return {type:'modulo', left:expand(value.left), right:expand(value.right)};
        return {type:'binary', operator:({'+':'ADD','-':'MINUS','*':'MULTIPLY','/':'DIVIDE','**':'POWER'})[value.operator], left:expand(value.left), right:expand(value.right)};
      };
      return expand(fn.result);
    }
    if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && ['bitAnd16', 'bitOr16', 'bitXor16', 'bitAnd32', 'bitOr32', 'bitXor32'].includes(node.callee.name)) {
      const name = node.callee.name, width = name.endsWith('32') ? 32 : 16, max = 2 ** width - 1;
      if (node.optional || node.arguments.length !== 2 || node.arguments.some(arg => arg.type === 'SpreadElement'))
        fail(node, `${name} requires two word arguments`);
      const useHelper = width === 32 && options.nativeReturnFunctions === true && node.arguments.some(arg => !(arg.type === 'Literal' && typeof arg.value === 'number' && Number.isInteger(arg.value) && arg.value >= 0 && arg.value <= max) && !(arg.type === 'Identifier' && scope.has(arg.name)));
      const actualArgs = node.arguments.map(arg => {
        if (arg.type === 'Literal' && typeof arg.value === 'number' && Number.isInteger(arg.value) && arg.value >= 0 && arg.value <= max)
          return expression(arg, scope);
        if (arg.type === 'Identifier' && scope.has(arg.name)) return expression(arg, scope);
        if (useHelper && arg.type !== 'Literal' && !(arg.type === 'UnaryExpression' && arg.operator === '-' && arg.argument.type === 'Literal')) {
          const value = expression(arg, scope);
          if (!['text', 'join', 'username', 'answer', 'boolValue', 'compare'].includes(value.type)) return value;
        }
        fail(arg, `${name} requires a 0–${max} integer literal or an immutable function parameter; pass dynamic values through a function parameter`);
      });
      const args = useHelper ? [{type:'parameter', name:'a'}, {type:'parameter', name:'b'}] : actualArgs;
      ensureBitTable(node);
      const num = value => ({type:'number', value});
      const binary = (operator, left, right) => ({type:'binary', operator, left, right});
      const modulo = (left, right) => ({type:'modulo', left, right});
      const floor = value => ({type:'mathRound', option:'ROUNDDOWN', value});
      const byte = (value, position) => modulo(position ? floor(binary('DIVIDE', value, num(256 ** position))) : value, num(256));
      const combine = position => {
        const index = binary('ADD', binary('ADD', binary('MULTIPLY', byte(args[0], position), num(256)), byte(args[1], position)), num(1));
        let result = {type:'listValue', name:bitTableId, variableId:bitTableId, mode:'first', index};
        const divisor = name.startsWith('bitAnd') ? 1 : name.startsWith('bitOr') ? 256 : 65536;
        if (divisor !== 1) result = floor(binary('DIVIDE', result, num(divisor)));
        return modulo(result, num(256));
      };
      let result = combine(0);
      for (let position = 1; position < width / 8; position++) result = binary('ADD', result, binary('MULTIPLY', combine(position), num(256 ** position)));
      if (!useHelper) return result;
      const helperName = `__ctk_${name}_v1`;
      if (functions.has(helperName) || byName.has(helperName)) fail(node, `Generated function conflicts with existing data: ${helperName}`);
      if (!generatedReturnFunctions.has(helperName)) generatedReturnFunctions.set(helperName, {name:helperName, parameters:['a', 'b'], returnsValue:true, body:[{type:'returnValue', value:result}]});
      return {type:'callValue', name:helperName, parameters:['a', 'b'], args:actualArgs};
    }
    if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && ['bitNot16', 'shiftLeft16', 'shiftRight16', 'bitNot32', 'shiftLeft32', 'shiftRight32'].includes(node.callee.name)) {
      const name = node.callee.name, width = name.endsWith('32') ? 32 : 16, max = 2 ** width - 1, count = name.startsWith('bitNot') ? 1 : 2;
      if (node.optional || node.arguments.length !== count || node.arguments.some(arg => arg.type === 'SpreadElement'))
        fail(node, `${name} requires ${count === 1 ? 'one word argument' : 'a word argument and constant shift count'}`);
      const input = node.arguments[0];
      if ((input.type === 'Literal' && (typeof input.value !== 'number' || !Number.isInteger(input.value) || input.value < 0 || input.value > max)) ||
          (input.type === 'UnaryExpression' && input.operator === '-' && input.argument.type === 'Literal'))
        fail(input, `${name} requires an integer from 0 to ${max}`);
      const value = expression(input, scope);
      if (['text', 'join', 'username', 'answer', 'boolValue', 'compare'].includes(value.type))
        fail(input, `${name} requires an integer from 0 to ${max}`);
      if (name.startsWith('bitNot')) return { type: 'binary', operator: 'MINUS', left: {type:'number',value:max}, right: value };
      const shift = node.arguments[1];
      if ((shift.type === 'Literal' && (typeof shift.value !== 'number' || !Number.isInteger(shift.value) || shift.value < 0 || shift.value >= width)) ||
          (shift.type === 'UnaryExpression' && shift.operator === '-' && shift.argument.type === 'Literal'))
        fail(shift, `${name} requires an integer shift count from 0 to ${width - 1}`);
      const countValue = expression(shift, scope);
      if (['text', 'join', 'username', 'answer', 'boolValue', 'compare'].includes(countValue.type))
        fail(shift, `${name} requires an integer shift count from 0 to ${width - 1}`);
      if (shift.type === 'Literal' && shift.value === 0) return value;
      const factor = shift.type === 'Literal' ? {type:'number',value:2 ** shift.value} : {type:'binary',operator:'POWER',left:{type:'number',value:2},right:countValue};
      if (name.startsWith('shiftLeft')) return {type:'modulo',left:{type:'binary',operator:'MULTIPLY',left:value,right:factor},right:{type:'number',value:2 ** width}};
      return {type:'mathRound',option:'ROUNDDOWN',value:{type:'binary',operator:'DIVIDE',left:value,right:factor}};
    }
    if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 'evenParity8') {
      if (node.optional || node.arguments.length !== 1 || node.arguments[0].type === 'SpreadElement')
        fail(node, 'evenParity8 requires one byte argument');
      const arg = node.arguments[0];
      if ((arg.type === 'Literal' && (typeof arg.value !== 'number' || !Number.isInteger(arg.value) || arg.value < 0 || arg.value > 255)) ||
          (arg.type === 'UnaryExpression' && arg.operator === '-' && arg.argument.type === 'Literal'))
        fail(arg, 'evenParity8 requires an integer from 0 to 255');
      const value = expression(arg, scope);
      if (['text', 'join', 'username', 'answer', 'boolValue', 'compare'].includes(value.type))
        fail(arg, 'evenParity8 requires an integer from 0 to 255');
      ensureParityTable(node);
      return { type: 'listValue', name: parityTableId, variableId: parityTableId, mode: 'first', index: { type: 'binary', operator: 'ADD', left: value, right: { type: 'number', value: 1 } } };
    }
    if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && ['bitAnd8', 'bitOr8', 'bitXor8'].includes(node.callee.name)) {
      if (node.optional || node.arguments.length !== 2 || node.arguments.some(arg => arg.type === 'SpreadElement'))
        fail(node, `${node.callee.name} requires two byte arguments`);
      for (const arg of node.arguments) {
        if (arg.type === 'Literal' && (typeof arg.value !== 'number' || !Number.isInteger(arg.value) || arg.value < 0 || arg.value > 255))
          fail(arg, `${node.callee.name} requires integers from 0 to 255`);
        if (arg.type === 'UnaryExpression' && arg.operator === '-' && arg.argument.type === 'Literal')
          fail(arg, `${node.callee.name} requires integers from 0 to 255`);
      }
      ensureBitTable(node);
      const args = node.arguments.map(arg => expression(arg, scope));
      args.forEach((arg, i) => {
        if (['text', 'join', 'username', 'answer', 'boolValue', 'compare'].includes(arg.type))
          fail(node.arguments[i], `${node.callee.name} requires integers from 0 to 255`);
      });
      const index = { type: 'binary', operator: 'ADD', left: { type: 'binary', operator: 'ADD', left: { type: 'binary', operator: 'MULTIPLY', left: args[0], right: { type: 'number', value: 256 } }, right: args[1] }, right: { type: 'number', value: 1 } };
      let value = { type: 'listValue', name: bitTableId, variableId: bitTableId, mode: 'first', index };
      const divisor = node.callee.name === 'bitAnd8' ? 1 : node.callee.name === 'bitOr8' ? 256 : 65536;
      if (divisor !== 1) value = { type: 'mathRound', option: 'ROUNDDOWN', value: { type: 'binary', operator: 'DIVIDE', left: value, right: { type: 'number', value: divisor } } };
      return { type: 'modulo', left: value, right: { type: 'number', value: 256 } };
    }
    if (
      node.type === 'Literal' &&
      typeof node.value === 'number' &&
      Number.isFinite(node.value)
    )
      return { type: 'number', value: node.value };
    if (node.type === 'Literal' && typeof node.value === 'string')
      return { type: 'text', value: node.value };
    if (node.type === 'Literal' && typeof node.value === 'boolean')
      return { type: 'boolValue', option: node.value ? 'TRUE' : 'FALSE' };
    if (
      node.type === 'UnaryExpression' &&
      node.operator === '-' &&
      node.argument.type === 'Literal' &&
      typeof node.argument.value === 'number' &&
      Number.isFinite(node.argument.value)
    )
      return { type: 'number', value: -node.argument.value };
    if (node.type === 'UnaryExpression' && node.operator === '-') {
      const value = expression(node.argument, scope);
      if (['text', 'join', 'username', 'answer'].includes(value.type))
        fail(node, 'Unary minus requires a numeric value');
      return {
        type: 'binary',
        operator: 'MULTIPLY',
        left: { type: 'number', value: -1 },
        right: value,
      };
    }
    if (node.type === 'UnaryExpression' && node.operator === '!') {
      const value = expression(node.argument, scope);
      if (!isBooleanExpression(value))
        fail(node, 'Logical negation requires a boolean expression');
      return { type: 'boolNot', value };
    }
    if (node.type === 'Identifier')
      return scope.has(node.name)
        ? { type: 'parameter', name: node.name }
        : { type: 'variable', ...scalarRef(node, scope) };
    if (node.type === 'MemberExpression' && node.computed) {
      const { list, index } = indexedList(node, scope);
      return { type: 'listValue', name: list.name, variableId: list.variableId, mode: 'first', index };
    }
    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'Identifier' &&
      ['mouseX', 'mouseY'].includes(node.callee.name) &&
      node.arguments.length === 0
    )
      return {
        type: 'mousePosition',
        axis: node.callee.name === 'mouseX' ? 'x' : 'y',
      };
    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'Identifier' &&
      ['faceAge', 'faceEmotion', 'faceShape'].includes(node.callee.name) &&
      node.arguments.length === 0
    )
      return { type: node.callee.name };
    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'Identifier' &&
      Object.hasOwn(FACE_PREDICATES, node.callee.name)
    ) {
      const spec = FACE_PREDICATES[node.callee.name];
      if (
        node.arguments.length !== 1 ||
        node.arguments[0].type !== 'Literal' ||
        !spec.values.includes(node.arguments[0].value)
      )
        fail(
          node,
          `Invalid ${node.callee.name} option; expected ${spec.values.join(', ')}`,
        );
      return { type: node.callee.name, value: node.arguments[0].value };
    }
    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'Identifier' &&
      node.callee.name === 'cameraMotion'
    ) {
      if (
        node.arguments.length !== 2 ||
        node.arguments.some((a) => a.type !== 'Literal') ||
        !validCameraTarget(project, kind, entityId, node.arguments[0].value) ||
        !['motion', 'direction'].includes(node.arguments[1].value)
      )
        fail(
          node,
          'cameraMotion requires a valid target and motion or direction',
        );
      return {
        type: 'cameraMotion',
        target: node.arguments[0].value,
        action: node.arguments[1].value,
      };
    }
    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'Identifier' &&
      node.callee.name === 'collides'
    ) {
      const [a, b] = node.arguments,
        owner = { kind, id: entityId };
      if (
        node.arguments.length !== 2 ||
        a.type !== 'Literal' ||
        b.type !== 'Literal' ||
        !validCollisionTarget(project, owner, a.value, true) ||
        !validCollisionTarget(project, owner, b.value, false)
      )
        fail(node, 'collides requires valid same-scene targets');
      return a.value === '__self' && b.value === '__mouse'
        ? { type: 'touchingMouse' }
        : { type: 'collision', first: a.value, second: b.value };
    }
    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'Identifier' &&
      node.callee.name === 'touchingColor'
    ) {
      const [a, color] = node.arguments,
        owner = { kind, id: entityId };
      if (
        node.arguments.length !== 2 ||
        a.type !== 'Literal' ||
        color.type !== 'Literal' ||
        !validCollisionTarget(project, owner, a.value, true) ||
        typeof color.value !== 'string' ||
        !/^#[0-9a-f]{6}$/i.test(color.value)
      )
        fail(node, 'touchingColor requires a valid target and hex color');
      return { type: 'touchingColor', target: a.value, color: color.value };
    }
    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'Identifier' &&
      node.callee.name === 'currentTime' &&
      node.arguments.length === 1 &&
      node.arguments[0].type === 'Literal' &&
      [
        'year',
        'month',
        'date',
        'week',
        'week_num',
        'hour',
        'minute',
        'second',
      ].includes(node.arguments[0].value)
    )
      return { type: 'time', part: node.arguments[0].value };
    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'Identifier' &&
      node.callee.name === 'getVar' &&
      node.arguments.length === 1
    )
      return { type: 'variable', ...refId(node.arguments[0]) };
    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'Identifier' &&
      node.callee.name === 'listLength' &&
      node.arguments.length === 1
    )
      return { type: 'listLength', ...listId(node.arguments[0]) };
    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'Identifier' &&
      node.callee.name === 'listLast' &&
      node.arguments.length === 1
    )
      return { type: 'listValue', ...listId(node.arguments[0]), mode: 'last' };
    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'Identifier' &&
      ['listItem', 'listFirstValue'].includes(node.callee.name) &&
      node.arguments.length === 2
    )
      return {
        type: 'listValue',
        ...listId(node.arguments[0]),
        mode: 'first',
        index: expression(node.arguments[1], scope),
      };
    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'Identifier' &&
      node.callee.name === 'equals' &&
      node.arguments.length === 2
    )
      return {
        type: 'compare',
        operator: 'EQ',
        left: expression(node.arguments[0], scope),
        right: expression(node.arguments[1], scope),
      };
    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'Identifier' &&
      node.callee.name === 'modulo' &&
      node.arguments.length === 2
    )
      return {
        type: 'modulo',
        left: expression(node.arguments[0], scope),
        right: expression(node.arguments[1], scope),
      };
    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'MemberExpression' &&
      !node.callee.computed &&
      node.callee.object.type === 'Identifier' &&
      node.callee.object.name === 'Math' &&
      ['abs', 'sqrt'].includes(node.callee.property.name)
    ) {
      if (node.optional || node.callee.optional)
        fail(node, 'Optional Math calls are unsupported');
      if (scope.has('Math') || byName.has('Math') || functions.has('Math'))
        fail(node.callee.object, 'Math is shadowed by a declaration or project variable');
      if (node.arguments.length !== 1)
        fail(node, `Math.${node.callee.property.name} expects one argument`);
      return {
        type: 'mathUnary',
        option: node.callee.property.name === 'abs' ? 'ABS' : 'ROOT',
        value: expression(node.arguments[0], scope),
      };
    }
    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'Identifier' &&
      node.callee.name === 'random' &&
      node.arguments.length === 2
    )
      return {
        type: 'random',
        from: expression(node.arguments[0], scope),
        to: expression(node.arguments[1], scope),
      };
    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'Identifier' &&
      ['sin', 'cos', 'tan', 'asin', 'acos', 'atan'].includes(
        node.callee.name,
      ) &&
      node.arguments.length === 1
    )
      return {
        type: 'trig',
        operator: node.callee.name.toUpperCase(),
        value: expression(node.arguments[0], scope),
      };
    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'Identifier' &&
      node.callee.name === 'joinText' &&
      node.arguments.length >= 2
    )
      return {
        type: 'join',
        items: node.arguments.map((arg) => expression(arg, scope)),
      };
    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'Identifier' &&
      ['answer', 'username'].includes(node.callee.name) &&
      node.arguments.length === 0
    )
      return { type: node.callee.name };
    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'Identifier' &&
      node.callee.name === 'cloudValue' &&
      node.arguments.length === 1
    )
      return {
        type: 'cloudVariable',
        id: cloudId(node.arguments[0], ['private', 'public']),
      };
    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'Identifier' &&
      node.callee.name === 'cloudListLength' &&
      node.arguments.length === 1
    )
      return {
        type: 'cloudListLength',
        id: cloudId(node.arguments[0], 'public_list'),
      };
    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'Identifier' &&
      node.callee.name === 'actorAttribute'
    ) {
      const [target, attr] = node.arguments;
      if (
        node.arguments.length !== 2 ||
        target.type !== 'Literal' ||
        attr.type !== 'Literal' ||
        !validActorAttribute(
          project,
          { kind, id: entityId },
          target.value,
          attr.value,
        )
      )
        fail(
          node,
          'actorAttribute requires a same-scene actor and valid built-in or local variable attribute',
        );
      return target.value === '__self' && ['0', '1', '2'].includes(attr.value)
        ? { type: 'attribute', attribute: attr.value }
        : {
            type: 'actorAttribute',
            target: target.value,
            attribute: attr.value,
          };
    }
    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'Identifier' &&
      node.callee.name === 'selfAttribute' &&
      node.arguments.length === 1 &&
      node.arguments[0].type === 'Literal' &&
      ['0', '1', '2'].includes(node.arguments[0].value)
    )
      return { type: 'attribute', attribute: node.arguments[0].value };
    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'Identifier' &&
      ['keyPressed', 'keyReleased'].includes(node.callee.name) &&
      node.arguments.length === 1 &&
      node.arguments[0].type === 'Literal' &&
      typeof node.arguments[0].value === 'string' &&
      (/^\d+$/.test(node.arguments[0].value) ||
        node.arguments[0].value === 'any')
    )
      return {
        type: 'keyPressed',
        event: node.callee.name === 'keyPressed' ? 'down' : 'up',
        key: node.arguments[0].value,
      };
    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'Identifier' &&
      [
        'touchingMouse',
        'collides',
        'touchingColor',
        'mouseDown',
        'mouseClick',
        'mouseUp',
      ].includes(node.callee.name) &&
      node.arguments.length === 0
    )
      return node.callee.name === 'touchingMouse'
        ? { type: 'touchingMouse' }
        : {
            type: 'mouse',
            event:
              node.callee.name === 'mouseDown'
                ? 'down'
                : node.callee.name === 'mouseUp'
                  ? 'up'
                  : 'click',
          };
    if (node.type === 'BinaryExpression') {
      const arithmetic = {
        '+': 'ADD',
        '-': 'MINUS',
        '*': 'MULTIPLY',
        '/': 'DIVIDE',
        '**': 'POWER',
      };
      const comparisons = { '<': 'LT', '<=': 'LTE', '>': 'GT', '>=': 'GTE' };
      if (arithmetic[node.operator]) {
        const left = expression(node.left, scope),
          right = expression(node.right, scope);
        if (
          node.operator === '+' &&
          [left, right].some((item) =>
            ['text', 'join', 'username', 'answer'].includes(item.type),
          )
        )
          fail(
            node,
            'Text concatenation with + is unsupported; use joinText()',
          );
        return {
          type: 'binary',
          operator: arithmetic[node.operator],
          left,
          right,
        };
      }
      if (comparisons[node.operator])
        return {
          type: 'compare',
          operator: comparisons[node.operator],
          left: expression(node.left, scope),
          right: expression(node.right, scope),
        };
      if (node.operator === '%')
        return {
          type: 'modulo',
          left: expression(node.left, scope),
          right: expression(node.right, scope),
        };
    }
    const extended = runHook('parseExpression', node, {
      expression,
      fail,
      scope,
      kind,
      entityId,
      project,
      entity,
      functions,
    });
    if (extended !== undefined) return extended;
    const expressionHints = {
      BinaryExpression: `operator ${node.operator}; use supported arithmetic APIs or consider equals() when its comparison semantics fit`,
      LogicalExpression: 'logical expressions are supported as if conditions, not as values',
      ConditionalExpression: 'use an if/else statement and assign the result',
      CallExpression: 'check the function name, argument count and supported API',
    };
    fail(node, `Unsupported expression (${node.type})${expressionHints[node.type] ? `: ${expressionHints[node.type]}` : ''}`);
  };
  const callback = (node) => {
    if (
      !node ||
      node.type !== 'ArrowFunctionExpression' ||
      node.async ||
      node.params.length ||
      node.body.type !== 'BlockStatement'
    )
      fail(node || ast, 'Expected () => { ... }');
    const hasReturn = value => value && typeof value === 'object' && (value.type === 'ReturnStatement' || Object.entries(value).some(([key, child]) => key !== 'loc' && (Array.isArray(child) ? child.some(hasReturn) : hasReturn(child))));
    if (hasReturn(node.body)) fail(node, 'Returning from callbacks is not supported');
    return node.body.body;
  };
  const constantNumber = (node) => {
    if (node.type === 'Literal' && typeof node.value === 'number')
      return node.value;
    if (node.type === 'UnaryExpression' && node.operator === '-') {
      const value = constantNumber(node.argument);
      return value === undefined ? undefined : -value;
    }
    if (
      node.type === 'BinaryExpression' &&
      ['+', '-', '*', '/', '**'].includes(node.operator)
    ) {
      const a = constantNumber(node.left),
        b = constantNumber(node.right);
      if (a === undefined || b === undefined) return undefined;
      return node.operator === '+'
        ? a + b
        : node.operator === '-'
          ? a - b
          : node.operator === '*'
            ? a * b
            : node.operator === '/'
              ? a / b
              : a ** b;
    }
    return undefined;
  };
  const conditionExpression = (node, scope) => {
    const value = expression(node, scope);
    if (!isBooleanExpression(value) && value.type !== 'logical')
      fail(node, 'Conditions require a comparison or boolean sensor');
    return value;
  };
  const conditional = (node, scope, thenBody, elseBody) => {
    let remaining = 256;
    const build = (condition, yes, no) => {
      if (--remaining < 0)
        fail(
          node,
          'Condition is too complex to preserve short-circuit semantics; split it into nested if statements or calculate intermediate flags',
        );
      if (condition.type === 'LogicalExpression' && condition.operator === '&&')
        return build(condition.left, [build(condition.right, yes, no)], no);
      if (condition.type === 'LogicalExpression' && condition.operator === '||')
        return build(condition.left, yes, [build(condition.right, yes, no)]);
      return {
        type: 'if',
        test: conditionExpression(condition, scope),
        then: yes,
        ...(no.length ? { else: no } : {}),
      };
    };
    const result = build(node, thenBody, elseBody);
    let expanded = 0;
    const count = (value) => {
      if (!value || typeof value !== 'object') return;
      if (++expanded > 5000)
        fail(
          node,
          'Condition expansion is too large to preserve short-circuit semantics; split it into nested if statements or calculate intermediate flags',
        );
      for (const child of Object.values(value)) count(child);
    };
    count(result);
    return result;
  };
  const body = (nodes, scope) => {
    const terminals = ['returnValue', ...extensions.flatMap((e) => e.terminalTypes || [])];
    const result = [];
    for (let i = 0; i < nodes.length; i++) {
      const value = statement(nodes[i], scope);
      const statements = Array.isArray(value) ? value : [value];
      for (const item of statements) {
        if (terminals.includes(item.type) && i < nodes.length - 1)
          fail(nodes[i], `${item.type} must be the final statement`);
        result.push(item);
      }
    }
    return result;
  };
  const memoryAccess = (memory, address, target, value) => {
    const size = memory.shardSize ?? 32768;
    const leaf = shard => {
      const start = shard * size;
      const id = `__ctk_memory_${memory.name}_${shard}`;
      const index = {type:'binary', operator:'ADD', left:{type:'binary', operator:'MINUS', left:address, right:{type:'number',value:start}}, right:{type:'number',value:1}};
      return target ? {type:'set', ...target, value:{type:'listValue', name:id, variableId:id, mode:'first', index}} : {type:'replaceListItem', list:{type:'list',name:id,variableId:id}, index, value};
    };
    const tree = (first, end) => {
      if (end - first === 1) return leaf(first);
      const middle = Math.floor((first + end) / 2);
      return {type:'if', test:{type:'compare', operator:'LT', left:address, right:{type:'number',value:middle * size}}, then:[tree(first, middle)], else:[tree(middle, end)]};
    };
    return {type:'if', test:{type:'compare', operator:'GTE', left:address, right:{type:'number',value:0}}, then:[{type:'if', test:{type:'compare', operator:'LT', left:address, right:{type:'number',value:memory.size}}, then:[tree(0, Math.ceil(memory.size / size))]}]};
  };
  const statement = (node, scope) => {
    if (node.type === 'VariableDeclaration' && scope.locals) {
      return node.declarations.map(declaration => {
        const local = declaration.id.type === 'Identifier' && scope.locals.get(declaration.id.name);
        if (!local || local.declaration !== declaration || scope.activeLocals.has(declaration.id.name)) fail(declaration, 'Function locals must be declared once at the top level');
        const value = expression(declaration.init, scope);
        scope.activeLocals.add(declaration.id.name);
        return {type:'set', name:local.name, variableId:local.variableId, value};
      });
    }
    if (node.type === 'ReturnStatement') {
      if (!scope.canReturn || !node.argument) fail(node, 'Return requires a value inside a native return function');
      return {type:'returnValue', value:expression(node.argument, scope)};
    }
    if (node.type === 'IfStatement') {
      if (
        node.consequent.type !== 'BlockStatement' ||
        (node.alternate && !['BlockStatement', 'IfStatement'].includes(node.alternate.type))
      )
        fail(node, 'If branches must use braces');
      const yes = body(node.consequent.body, scope),
        no = node.alternate?.type === 'IfStatement'
          ? [statement(node.alternate, scope)]
          : node.alternate ? body(node.alternate.body, scope) : [];
      if (node.test.type === 'LogicalExpression')
        return conditional(node.test, scope, yes, no);
      return {
        type: 'if',
        test: conditionExpression(node.test, scope),
        then: yes,
        ...(node.alternate ? { else: no } : {}),
      };
    }
    if (node.type !== 'ExpressionStatement') {
      const hints = { WhileStatement: 'use repeatUntil() or forever()', ForStatement: 'use repeat() with an explicit counter', ReturnStatement: 'ordinary functions do not currently support return values', VariableDeclaration: 'declare project variables at the top level' };
      fail(node, `Unsupported statement (${node.type})${hints[node.type] ? `: ${hints[node.type]}` : ''}`);
    }
    const expr = node.expression;
    if (expr.type === 'AssignmentExpression' && expr.left.type === 'MemberExpression' && expr.left.computed) {
      if (expr.operator !== '=') fail(expr, 'List indexed assignment supports only =');
      const { list, index } = indexedList(expr.left, scope);
      return { type: 'replaceListItem', list, index, value: expression(expr.right, scope) };
    }
    if (expr.type === 'UpdateExpression' && expr.argument.type === 'Identifier') {
      if (scope.has(expr.argument.name))
        fail(expr.argument, 'Function parameters cannot be assigned');
      return {
        type: 'change',
        ...scalarRef(expr.argument, scope, true),
        value: { type: 'number', value: expr.operator === '++' ? 1 : -1 },
      };
    }
    if (
      expr.type === 'AssignmentExpression' &&
      ['=', '+=', '-=', '*=', '/=', '%='].includes(expr.operator)
    ) {
      if (scope.has(expr.left.name))
        fail(expr.left, 'Function parameters cannot be assigned');
      const variable = scalarRef(expr.left, scope, true);
      const value = expression(expr.right, scope);
      if (expr.operator === '%=') return {
        type: 'set',
        ...variable,
        value: { type: 'modulo', left: { type: 'variable', ...variable }, right: value },
      };
      if (!['=', '+='].includes(expr.operator)) return {
        type: 'set',
        ...variable,
        value: {
          type: 'binary',
          operator: { '-=': 'MINUS', '*=': 'MULTIPLY', '/=': 'DIVIDE', '%=': 'MODULO' }[expr.operator],
          left: { type: 'variable', ...variable },
          right: value,
        },
      };
      return {
        type: expr.operator === '=' ? 'set' : 'change',
        ...variable,
        value,
      };
    }
    if (
      expr.type !== 'CallExpression' ||
      expr.callee.type !== 'Identifier' ||
      expr.optional
    )
      fail(expr, 'Expected a supported function call');
    const name = expr.callee.name,
      args = expr.arguments;
    if (name === 'readMemoryByte' || name === 'writeMemoryByte') {
      if (args.length !== 3 || args[0].type !== 'Literal' || typeof args[0].value !== 'string') fail(expr, `${name} requires a memory name, address, and ${name === 'readMemoryByte' ? 'destination variable' : 'byte value'}`);
      const memory = (options.byteMemories || []).find(item => item.name === args[0].value);
      if (!memory) fail(args[0], `Unknown byte memory ${args[0].value}`);
      const stable = (arg, max, label) => {
        if (arg.type === 'Literal' && typeof arg.value === 'number' && Number.isInteger(arg.value) && arg.value >= 0 && arg.value <= max) return expression(arg, scope);
        if (arg.type === 'Identifier' && scope.has(arg.name)) return expression(arg, scope);
        fail(arg, `${name} ${label} must be an integer literal or function parameter`);
      };
      const address = stable(args[1], memory.size - 1, 'address');
      const target = name === 'readMemoryByte' ? scalarRef(args[2], scope, true) : null;
      if (target && scope.has(args[2].name)) fail(args[2], 'Memory destination must be a mutable scalar variable');
      const value = target ? null : stable(args[2], 255, 'value');
      return memoryAccess(memory, address, target, value);
    }
    if (name === 'fillMemoryBytes' || name === 'copyMemoryBytes') {
      const copying = name === 'copyMemoryBytes';
      if (args.length !== (copying ? 7 : 5) || args.some(arg => arg.type === 'SpreadElement')) fail(expr, `${name} requires ${copying ? 7 : 5} arguments`);
      const memory = arg => {
        if (arg.type !== 'Literal' || typeof arg.value !== 'string') fail(arg, `${name} requires a literal memory name`);
        const found = (options.byteMemories || []).find(item => item.name === arg.value);
        if (!found) fail(arg, `Unknown byte memory ${arg.value}`);
        return found;
      };
      const stable = (arg, max, label) => {
        if (arg.type === 'Literal' && typeof arg.value === 'number' && Number.isInteger(arg.value) && arg.value >= 0 && arg.value <= max) return expression(arg, scope);
        if (arg.type === 'Identifier' && scope.has(arg.name)) return expression(arg, scope);
        fail(arg, `${name} ${label} must be an integer literal or function parameter`);
      };
      const scratch = arg => {
        if (arg.type !== 'Identifier' || scope.has(arg.name)) fail(arg, `${name} requires mutable scalar scratch variables`);
        return scalarRef(arg, scope, true);
      };
      const dst = memory(args[0]), dstStart = stable(args[1], dst.size, 'destination start');
      const src = copying ? memory(args[2]) : null;
      const srcStart = copying ? stable(args[3], src.size, 'source start') : null;
      const count = stable(args[copying ? 4 : 2], 4194304, 'count');
      const value = copying ? null : stable(args[3], 255, 'value');
      const cursor = scratch(args[copying ? 5 : 4]);
      const temporary = copying ? scratch(args[6]) : null;
      if (copying && cursor.name === temporary.name && cursor.variableId === temporary.variableId) fail(args[6], 'copyMemoryBytes requires distinct scratch variables');
      const num = value => ({type:'number', value});
      const binary = (operator, left, right) => ({type:'binary', operator, left, right});
      const cursorValue = {type:'variable', ...cursor};
      const repeat = reverse => {
        const offset = cursorValue;
        const dstAddress = binary('ADD', dstStart, offset);
        const work = copying ? [memoryAccess(src, binary('ADD', srcStart, offset), temporary, null), memoryAccess(dst, dstAddress, null, {type:'variable', ...temporary})] : [memoryAccess(dst, dstAddress, null, value)];
        return [{type:'set', ...cursor, value:reverse ? binary('MINUS', count, num(1)) : num(0)}, {type:'repeat', times:count, body:[...work, {type:'change', ...cursor, value:num(reverse ? -1 : 1)}]}];
      };
      const forward = repeat(false);
      let operation = copying && dst.name === src.name ? [{type:'if', test:{type:'compare', operator:'GT', left:dstStart, right:srcStart}, then:repeat(true), else:forward}] : forward;
      const checks = [{value:count, operator:'GTE', limit:num(0)}, {value:dstStart, operator:'GTE', limit:num(0)}, {value:binary('ADD', dstStart, count), operator:'LTE', limit:num(dst.size)}];
      if (copying) checks.push({value:srcStart, operator:'GTE', limit:num(0)}, {value:binary('ADD', srcStart, count), operator:'LTE', limit:num(src.size)});
      for (const check of checks.reverse()) operation = [{type:'if', test:{type:'compare', operator:check.operator, left:check.value, right:check.limit}, then:operation}];
      return operation[0];
    }
    if (name === 'fillBytes' || name === 'copyBytes') {
      const expected = name === 'fillBytes' ? 4 : 5;
      if (args.length !== expected || args.some(arg => arg.type === 'SpreadElement'))
        fail(expr, `${name} requires ${expected} arguments`);
      const list = arg => {
        if (arg.type !== 'CallExpression' || arg.optional || arg.callee.type !== 'Identifier' || arg.callee.name !== 'listRef')
          fail(arg, `${name} requires listRef(ID)`);
        const result = expression(arg, scope);
        if (result.type !== 'list') fail(arg, `${name} requires listRef(ID)`);
        return { ...result, variableId: arg.arguments[0].value };
      };
      const integer = (arg, label, min, max) => {
        if (arg.type !== 'Literal' || typeof arg.value !== 'number' || !Number.isInteger(arg.value) || arg.value < min || arg.value > max)
          fail(arg, `${name} ${label} must be an integer literal from ${min} to ${max}`);
        return arg.value;
      };
      const target = list(args[0]);
      const targetStart = integer(args[1], 'target start', 0, 99999);
      const source = name === 'copyBytes' ? list(args[2]) : null;
      const sourceStart = source ? integer(args[3], 'source start', 0, 99999) : 0;
      const count = integer(args[source ? 4 : 2], 'count', 1, 256);
      const value = source ? null : args[3].type === 'Identifier' && scope.has(args[3].name)
        ? expression(args[3], scope)
        : {type:'number', value:integer(args[3], 'value', 0, 255)};
      const targetData = variables.find(v => v.id === target.variableId);
      const sourceData = source && variables.find(v => v.id === source.variableId);
      if (targetStart + count > targetData.initial.length || (source && sourceStart + count > sourceData.initial.length))
        fail(expr, `${name} range exceeds the declared initial list length`);
      const offsets = Array.from({length: count}, (_, i) => i);
      if (source && target.variableId === source.variableId && targetStart > sourceStart && targetStart < sourceStart + count) offsets.reverse();
      return offsets.map(offset => ({
        type:'replaceListItem', list:target, index:{type:'number', value:targetStart + offset + 1},
        value:source ? {type:'listValue', name:source.name, variableId:source.variableId, mode:'first', index:{type:'number', value:sourceStart + offset + 1}} : value,
      }));
    }
    if (['setVar', 'changeVar'].includes(name) && args.length === 2)
      return {
        type: name === 'setVar' ? 'set' : 'change',
        ...refId(args[0]),
        value: expression(args[1], scope),
      };
    if (['showVar', 'hideVar'].includes(name) && args.length === 1)
      return {
        type: name === 'showVar' ? 'showVariable' : 'hideVariable',
        ...refId(args[0]),
      };
    if (['cameraOn', 'cameraOff'].includes(name) && args.length === 0)
      return { type: name };
    if (name === 'cameraOpacity' && args.length === 1)
      return { type: 'cameraOpacity', value: expression(args[0], scope) };
    if (name === 'captureFace' && args.length === 0)
      return { type: 'captureFace' };
    if (name === 'ask' && args.length === 1)
      return { type: 'ask', text: expression(args[0], scope) };
    if (name === 'setCloud' && args.length === 2)
      return {
        type: 'setCloudVariable',
        id: cloudId(args[0], ['private', 'public']),
        value: expression(args[1], scope),
      };
    if (name === 'prependCloudList' && args.length === 2)
      return {
        type: 'appendCloudList',
        id: cloudId(args[0], 'public_list'),
        position: 'first',
        value: expression(args[1], scope),
      };
    if (name === 'appendCloudList' && args.length === 2)
      return {
        type: 'appendCloudList',
        id: cloudId(args[0], 'public_list'),
        value: expression(args[1], scope),
      };
    if (
      ['deleteCloudLast', 'clearCloudList'].includes(name) &&
      args.length === 1
    )
      return {
        type: 'deleteCloudList',
        id: cloudId(args[0], 'public_list'),
        mode: name === 'deleteCloudLast' ? 'last' : 'all',
      };
    if (name === 'deleteCloudList' && args.length === 2)
      return {
        type: 'deleteCloudList',
        id: cloudId(args[0], 'public_list'),
        index: expression(args[1], scope),
      };
    if (['showCloudList', 'hideCloudList'].includes(name) && args.length === 1)
      return { type: name, id: cloudId(args[0], 'public_list') };
    if (name === 'showRanking' && args.length === 1)
      return { type: 'showRanking', id: cloudId(args[0], 'private') };
    if (name === 'hideRanking' && args.length === 0)
      return { type: 'hideRanking' };
    if (
      name === 'setEffect' &&
      args.length === 2 &&
      args[0].type === 'Literal' &&
      ['0', '1', '2', '3', '4', '5', '6', '7'].includes(args[0].value)
    )
      return {
        type: 'setEffect',
        scope: args[0].value,
        value: expression(args[1], scope),
      };
    if (
      name === 'setFillColor' &&
      args.length === 1 &&
      args[0].type === 'Literal' &&
      typeof args[0].value === 'string' &&
      /^#[0-9a-f]{6}$/i.test(args[0].value)
    )
      return { type: 'setFillColor', color: args[0].value };
    if (
      ['nextCostume', 'previousCostume'].includes(name) &&
      args.length === 0
    ) {
      if (kind !== 'actors') fail(expr, `${name} requires an actor`);
      return { type: name };
    }
    if (
      name === 'setLayer' &&
      args.length === 1 &&
      args[0].type === 'Literal' &&
      ['peak', 'bottom', 'previous_level', 'next_level'].includes(args[0].value)
    )
      return { type: 'theatreLayer', layer: args[0].value };
    if (
      name === 'cloneActor' &&
      args.length === 1 &&
      args[0].type === 'Literal' &&
      typeof args[0].value === 'string'
    ) {
      const target = args[0].value,
        scene = kind === 'scenes' ? entityId : entity.scene;
      if (
        !(target === '__self' && kind === 'actors') &&
        (!project.theatre.actors?.[target] ||
          project.theatre.actors[target].scene !== scene)
      )
        fail(args[0], `Unknown actor or actor in another scene: ${target}`);
      return { type: 'mirror', actorId: args[0].value };
    }
    if (
      name === 'setCostume' &&
      args.length === 1 &&
      args[0].type === 'Literal' &&
      typeof args[0].value === 'string'
    ) {
      if (kind !== 'actors') fail(expr, 'setCostume requires an actor');
      if (
        !Array.isArray(entity.styles) ||
        !entity.styles.includes(args[0].value)
      )
        fail(args[0], `Unknown costume ${args[0].value}`);
      return {
        type: 'setCostume',
        index: { type: 'costume', styleId: args[0].value },
      };
    }
    if (name === 'appendList' && args.length === 2)
      return {
        type: 'appendList',
        ...listId(args[0]),
        value: expression(args[1], scope),
      };
    if (name === 'insertList' && args.length === 3)
      return {
        type: 'insertList',
        ...listId(args[0]),
        index: expression(args[1], scope),
        value: expression(args[2], scope),
      };
    if (name === 'deleteListLast' && args.length === 1)
      return { type: 'deleteList', ...listId(args[0]), mode: 'last' };
    if (name === 'clearList' && args.length === 1)
      return { type: 'deleteList', ...listId(args[0]), mode: 'all' };
    if (
      ['deleteListItem', 'deleteListFirst'].includes(name) &&
      args.length === 2
    )
      return {
        type: 'deleteList',
        ...listId(args[0]),
        mode: 'first',
        index: expression(args[1], scope),
      };
    if (
      name === 'broadcastAndWait' &&
      args.length === 1 &&
      args[0].type === 'Literal' &&
      typeof args[0].value === 'string'
    )
      return { type: 'broadcastAndWait', message: args[0].value };
    if (name === 'broadcastAndWait' && args.length === 1)
      return {
        type: 'broadcastAndWait',
        messageValue: expression(args[0], scope),
      };
    if (
      name === 'switchScreen' &&
      args.length === 1 &&
      args[0].type === 'Literal' &&
      typeof args[0].value === 'string'
    ) {
      if (!project.theatre.scenes?.[args[0].value])
        fail(args[0], `Unknown scene ${args[0].value}`);
      return { type: 'switchScreen', sceneId: args[0].value };
    }
    if (['repeat', 'repeatTimes'].includes(name) && args.length === 2) {
      const value = constantNumber(args[0]);
      if (value !== undefined && !Number.isFinite(value))
        fail(args[0], 'Repeat count must not be NaN or infinite');
      return {
        type: 'repeat',
        times: expression(args[0], scope),
        body: body(callback(args[1]), scope),
      };
    }
    if (name === 'forever' && args.length === 1)
      return { type: 'forever', body: body(callback(args[0]), scope) };
    if (name === 'warp' && args.length === 1)
      return { type: 'warp', body: body(callback(args[0]), scope) };
    if (
      name === 'stop' &&
      args.length === 1 &&
      args[0].type === 'Literal' &&
      ['0', '1', '2', '3'].includes(args[0].value)
    )
      return { type: 'stop', scope: args[0].value };
    const noArgs = {
      penUp: 'penUp',
      penDown: 'penDown',
      clearDrawing: 'clearDrawing',
      appear: 'appear',
      disappear: 'disappear',
    };
    if (Object.hasOwn(noArgs, name) && args.length === 0)
      return { type: noArgs[name] };
    const oneArg = {
      wait: ['wait', 'time'],
      pointTowards: ['pointTowards', 'degrees'],
      goForward: ['goForward', 'steps'],
      moveSteps: ['goForward', 'steps'],
      rotate: ['rotate', 'degrees'],
      turn: ['rotate', 'degrees'],
      setScale: ['setScale', 'scale'],
      setPenSize: ['setPenSize', 'size'],
    };
    if (Object.hasOwn(oneArg, name) && args.length === 1)
      return {
        type: oneArg[name][0],
        [oneArg[name][1]]: expression(args[0], scope),
      };
    if (name === 'moveTo' && args.length === 2)
      return {
        type: 'moveTo',
        x: expression(args[0], scope),
        y: expression(args[1], scope),
      };
    if (['changeX', 'changeY'].includes(name) && args.length === 1)
      return {
        type: 'changeCoordinate',
        axis: name === 'changeX' ? 'x' : 'y',
        value: expression(args[0], scope),
      };
    if (
      name === 'setPenColor' &&
      args.length === 1 &&
      args[0].type === 'Literal' &&
      typeof args[0].value === 'string' &&
      /^#[0-9a-f]{6}$/i.test(args[0].value)
    )
      return { type: 'setPenColor', color: args[0].value };
    const extended = runHook('parseStatement', name, args, {
      expression,
      conditionExpression,
      callback,
      body,
      fail,
      scope,
      kind,
      entityId,
      project,
      entity,
      functions,
      node: expr,
    });
    if (extended !== undefined) return extended;
    if (functions.get(name)?.returnsValue) fail(expr, `Native return function ${name} must be used as a value`);
    if (inlineFunctions.has(name)) fail(expr, `Inline return function ${name} must be used as a value`);
    const fn = functions.get(name);
    if (fn && args.length === fn.params.length)
      return {
        type: 'call',
        name,
        parameters: fn.params,
        args: args.map((arg) => expression(arg, scope)),
      };
    fail(expr, `Unsupported call or wrong argument count: ${name}`);
  };
  const scripts = [];
  for (const item of ast.body) {
    if (
      item.type === 'FunctionDeclaration' ||
      item.type === 'VariableDeclaration'
    )
      continue;
    const call = item.expression;
    if (
      item.type === 'ExpressionStatement' &&
      call?.type === 'CallExpression' &&
      call.callee.type === 'Identifier' &&
      call.callee.name === 'onCloneStart' &&
      call.arguments.length === 1
    ) {
      if (kind !== 'actors') fail(item, 'onCloneStart requires an actor');
      scripts.push({
        event: 'mirrorStart',
        body: body(callback(call.arguments[0]), new Set()),
      });
      continue;
    }
    if (
      item.type === 'ExpressionStatement' &&
      call?.type === 'CallExpression' &&
      call.callee.type === 'Identifier' &&
      call.callee.name === 'onMessage' &&
      call.arguments.length === 2 &&
      call.arguments[0].type === 'Literal' &&
      typeof call.arguments[0].value === 'string'
    ) {
      scripts.push({
        event: 'message',
        message: call.arguments[0].value,
        body: body(callback(call.arguments[1]), new Set()),
      });
      continue;
    }
    if (
      item.type === 'ExpressionStatement' &&
      call?.type === 'CallExpression' &&
      call.callee.type === 'Identifier' &&
      call.callee.name === 'onMessage' &&
      call.arguments.length === 2
    ) {
      const scope = new Set();
      scripts.push({
        event: 'message',
        messageValue: expression(call.arguments[0], scope),
        body: body(callback(call.arguments[1]), scope),
      });
      continue;
    }
    if (
      item.type === 'ExpressionStatement' &&
      call?.type === 'CallExpression' &&
      call.callee.type === 'Identifier' &&
      call.callee.name === 'onBackdropChange' &&
      call.arguments.length === 2 &&
      call.arguments[0].type === 'Literal' &&
      typeof call.arguments[0].value === 'string'
    ) {
      const sceneId = call.arguments[0].value;
      if (!project.theatre.scenes?.[sceneId])
        fail(call.arguments[0], `Unknown scene ${sceneId}`);
      scripts.push({
        event: 'backdropChange',
        sceneId,
        body: body(callback(call.arguments[1]), new Set()),
      });
      continue;
    }
    const extendedEvent = runHook('parseEvent', item, {
      fail,
      callback,
      body,
      expression,
      conditionExpression,
      kind,
      entityId,
      project,
      entity,
    });
    if (extendedEvent !== undefined) {
      scripts.push(extendedEvent);
      continue;
    }
    if (
      item.type !== 'ExpressionStatement' ||
      call?.type !== 'CallExpression' ||
      call.callee.type !== 'Identifier' ||
      !['onStart', 'onClick'].includes(call.callee.name) ||
      call.arguments.length !== 1
    )
      fail(item, 'Expected onStart/onClick callback or function declaration');
    if (call.callee.name === 'onClick' && kind !== 'actors')
      fail(item, 'onClick requires an actor');
    scripts.push({
      event: call.callee.name === 'onStart' ? 'start' : 'spriteClick',
      body: body(callback(call.arguments[0]), new Set()),
    });
  }
  const program = {
    version: 1,
    variables,
    entities: [
      {
        kind,
        id: entityId,
        scripts,
        ...([...functions.keys()].some(name => !inlineFunctions.has(name)) || generatedReturnFunctions.size
          ? {
              functions: [...[...functions].filter(([name]) => !inlineFunctions.has(name)).map(([name, fn]) => ({
                name,
                parameters: fn.params,
                ...(fn.returnsValue ? {returnsValue:true} : {}),
                body: body(fn.node.body.body, Object.assign(new Set(fn.params), {canReturn:!!fn.returnsValue, locals:fn.locals, activeLocals:new Set()})),
              })), ...generatedReturnFunctions.values()],
            }
          : {}),
      },
    ],
  };
  require('./validate-control').validateControl(program);
  return program;
}
module.exports = { parseJavaScript };
