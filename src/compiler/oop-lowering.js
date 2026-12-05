const acorn = require('acorn');
const { createHash } = require('node:crypto');

// This deliberately accepts only straight-line programs: generated temporaries
// are shared variables and must not be exposed to reentrant event handlers.
function lowerOop(project, kind, entityId, text, parsePlain) {
  let ast;
  try { ast = acorn.parse(text, { ecmaVersion: 2022, locations: true }); }
  catch (error) { throw new Error(`${error.loc?.line || 1}:${(error.loc?.column || 0) + 1}: ${error.message}`); }
  if (!ast.body.some(n => n.type === 'ClassDeclaration')) return null;
  const fail = (n, message) => { throw new Error(`${n.loc.start.line}:${n.loc.start.column + 1}: ${message}`); };
  const prefix = `__ctk_oop_${createHash('sha256').update(`${kind}/${entityId}`).digest('hex').slice(0, 12)}_`;
  if (text.includes(prefix)) fail(ast, 'OOP generated variable name conflicts with source');
  const classes = new Map(), refs = new Map(), scalarLocals = new Map(), globals = new Set(), generated = [], lists = [];
  // These APIs accept only numeric arguments or no arguments.  Arguments are
  // lowered with the same restricted, side-effect-free rules as OOP fields.
  const actions = new Map(Object.entries({
    changeX: 1, changeY: 1, moveTo: 2, moveSteps: 1, goForward: 1,
    rotate: 1, turn: 1, pointTowards: 1, setScale: 1, setPenSize: 1,
    penUp: 0, penDown: 0, clearDrawing: 0, appear: 0, disappear: 0,
    nextCostume: 0, previousCostume: 0,
  }));
  const isAction = node => node.type === 'CallExpression' && !node.optional &&
    node.callee.type === 'Identifier' && actions.has(node.callee.name);
  const isRepeat = node => node.type === 'CallExpression' && node.callee.type === 'Identifier' && ['repeat', 'repeatTimes'].includes(node.callee.name);
  const loopNames = ['repeatUntil', 'waitUntil', 'forever'];
  const loopApi = node => node.type === 'CallExpression' && node.callee.type === 'Identifier' && loopNames.includes(node.callee.name);
  const loopCallback = node => node.callee.name === 'forever' ? node.arguments[0] : node.arguments[1];
  const accessible = new Map();
  for (const variable of Object.values(project.variables || {})) {
    if (!variable.is_global && variable.current_entity !== entityId) continue;
    const name = variable.name;
    accessible.set(name, [...(accessible.get(name) || []), variable]);
  }
  for (const [name, matches] of accessible) if (matches.length === 1 && matches[0].type !== 'list') globals.add(name);
  let serial = 0, allocations = 0;
  const temp = () => { const name = `${prefix}v${serial++}`; generated.push(`let ${name} = 0;`); return name; };
  for (const n of ast.body) {
    if (n.type === 'VariableDeclaration') {
      for (const d of n.declarations) if (d.id.type === 'Identifier') globals.add(d.id.name);
    }
    if (n.type !== 'ClassDeclaration') continue;
    if (!n.id || n.superClass) fail(n, 'OOP supports only named classes without inheritance');
    if (classes.has(n.id.name)) fail(n, 'Duplicate class');
    const info = { fields: new Map(), methods: new Map() };
    classes.set(n.id.name, info);
    for (const member of n.body.body) {
      if (member.static || member.computed || member.key.type !== 'Identifier') fail(member, 'Static, private and computed class members are unsupported');
      const name = member.key.name;
      if (member.type === 'PropertyDefinition') {
        if (info.fields.has(name)) fail(member, 'Duplicate field');
        if (!member.value) fail(member, 'Fields require an explicit numeric initializer');
        const id = `${prefix}list${lists.length}`;
        info.fields.set(name, { id, init: member.value, node: member });
        lists.push({ id, name: id, kind: 'list', global: true, initial: [] });
      } else if (member.type === 'MethodDefinition') {
        if (member.kind !== 'method' && member.kind !== 'constructor') fail(member, 'Getters and setters are unsupported');
        if (member.value.async || member.value.generator || member.value.params.some(p => p.type !== 'Identifier')) fail(member, 'Methods require synchronous simple parameters');
        if (new Set(member.value.params.map(p => p.name)).size !== member.value.params.length) fail(member, 'Duplicate method parameter');
        const body = member.value.body.body;
        const isReturn = body.length === 1 && body[0].type === 'ReturnStatement';
        if (isReturn && (member.kind === 'constructor' || !body[0].argument)) fail(body[0], 'Return methods require one return expression and cannot be constructors');
        if (!isReturn) for (const s of body) if (s.type !== 'VariableDeclaration' && !isMethodStatement(s)) fail(s, 'Methods support only local declarations, field assignments, supported actions, conditional branches or a single return expression');
        if (info.methods.has(name)) fail(member, 'Duplicate method');
        info.methods.set(name, member);
      } else fail(member, 'Unsupported class member');
    }
    for (const [name, member] of info.methods) {
      if (info.fields.has(name)) fail(member, `Field and method cannot share the name ${name}`);
    }
  }
  // A constructor may introduce fields by unconditional direct assignment.
  // Their backing cells are reserved up front, but are not treated as JS values
  // until their original assignments have run.
  for (const info of classes.values()) {
    const ctor = info.methods.get('constructor');
    if (!ctor) continue;
    for (const statement of ctor.value.body.body) {
      const e = statement.type === 'ExpressionStatement' && statement.expression;
      const left = e?.type === 'AssignmentExpression' && e.operator === '=' && e.left;
      if (!left || left.type !== 'MemberExpression' || left.computed || left.optional || left.object.type !== 'ThisExpression' || left.property.type !== 'Identifier') continue;
      const name = left.property.name;
      if (info.fields.has(name)) continue;
      if (info.methods.has(name)) fail(left, `Field and method cannot share the name ${name}`);
      const id = `${prefix}list${lists.length}`;
      info.fields.set(name, { id, init: null, node: left });
      lists.push({ id, name: id, kind: 'list', global: true, initial: [] });
    }
  }
  const checkClassCalls = node => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && classes.has(node.callee.name))
      fail(node.callee, `Class ${node.callee.name} cannot be called without new`);
    for (const [key, value] of Object.entries(node)) {
      if (key === 'loc') continue;
      if (Array.isArray(value)) value.forEach(checkClassCalls);
      else if (value && typeof value === 'object') checkClassCalls(value);
    }
  };
  checkClassCalls(ast);
  const starts = ast.body.filter(n => n.type === 'ExpressionStatement' && n.expression.type === 'CallExpression' && n.expression.callee.type === 'Identifier' && n.expression.callee.name === 'onStart');
  if (starts.length !== 1) fail(ast, 'OOP requires exactly one onStart event');
  for (const n of ast.body) if (!['ClassDeclaration', 'VariableDeclaration', 'ExpressionStatement'].includes(n.type)) fail(n, 'OOP does not support top-level functions or other declarations');
  const event = starts[0].expression;
  const callback = event.arguments[0];
  if (event.arguments.length !== 1 || callback?.type !== 'ArrowFunctionExpression' || callback.async || callback.params.length || callback.body.type !== 'BlockStatement') fail(event, 'Expected onStart(() => { ... })');
  const eventDeclaresMath = callback.body.body.some(s => s.type === 'VariableDeclaration' && s.declarations.some(d => d.id.type === 'Identifier' && d.id.name === 'Math'));
  for (const statement of callback.body.body) {
    if (statement.type !== 'VariableDeclaration') continue;
    for (const declaration of statement.declarations)
      if (declaration.id.type === 'Identifier' && (actions.has(declaration.id.name) || ['repeat', 'repeatTimes', ...loopNames].includes(declaration.id.name)))
        fail(declaration.id, `Object reference conflicts with action ${declaration.id.name}`);
  }
  // Validate original top-level declarations without shifting their locations.
  // The plain frontend owns their rules (including template collisions).
  const mask = s => s.replace(/[^\r\n]/g, ' ');
  let declarationsOnly = text;
  for (const n of [...ast.body].reverse()) {
    if (n.type !== 'VariableDeclaration') declarationsOnly = declarationsOnly.slice(0, n.start) + mask(text.slice(n.start, n.end)) + declarationsOnly.slice(n.end);
  }
  parsePlain(project, kind, entityId, declarationsOnly);
  // Other events are parsed in their original source locations. They cannot
  // access the OOP event's local references or compiler-owned temporary data.
  let otherEventSource = text;
  for (const n of [...ast.body].reverse()) {
    if (n.type === 'ClassDeclaration' || n === starts[0])
      otherEventSource = otherEventSource.slice(0, n.start) + mask(text.slice(n.start, n.end)) + otherEventSource.slice(n.end);
  }
  const otherEvents = parsePlain(project, kind, entityId, otherEventSource).entities[0].scripts;
  const outputs = [];
  const field = (node, ctx) => {
    if (node.computed || node.optional || node.property.type !== 'Identifier') fail(node, 'Dynamic properties are unsupported');
    let receiver;
    if (node.object.type === 'ThisExpression') receiver = ctx.receiver;
    else if (!ctx.receiver && node.object.type === 'Identifier') receiver = refs.get(node.object.name);
    if (!receiver) fail(node.object, 'Expected an initialized object reference');
    const spec = receiver.info.fields.get(node.property.name);
    if (!spec) fail(node.property, `Unknown field ${node.property.name}`);
    return { receiver, spec };
  };
  const expr = (n, ctx = {}) => {
    if (!n) fail(ast, 'Missing expression');
    if (n.type === 'Literal' && typeof n.value === 'number' && Number.isFinite(n.value)) return String(n.value);
    if (n.type === 'Identifier') {
      if (ctx.uninitialized?.has(n.name)) fail(n, 'Method local used before initialization');
      if (ctx.params?.has(n.name)) return ctx.params.get(n.name);
      if (!ctx.receiver && scalarLocals.has(n.name)) return scalarLocals.get(n.name).name;
      if (globals.has(n.name) && !refs.has(n.name)) return n.name;
      fail(n, 'Expected a numeric parameter or declared scalar');
    }
    if (n.type === 'MemberExpression') {
      if (ctx.initializer && n.object.type !== 'ThisExpression') fail(n, 'Field initializers can only read earlier fields on this');
      const f = field(n, ctx);
      if (ctx.initializer && !ctx.initializedFields.has(n.property.name)) fail(n, 'Field initializer can only read earlier initialized fields');
      if (ctx.constructorInit && !ctx.initializedFields.has(n.property.name)) fail(n, 'Constructor cannot read an uninitialized field');
      return `listItem(${JSON.stringify(f.spec.id)}, ${f.receiver.name})`;
    }
    if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && !n.callee.computed && n.callee.object.type === 'Identifier' && n.callee.object.name === 'Math' && ['abs', 'sqrt'].includes(n.callee.property.name)) {
      if (n.optional || n.callee.optional) fail(n, 'Optional Math calls are unsupported');
      if (globals.has('Math') || accessible.has('Math') || classes.has('Math') || ctx.params?.has('Math') || ctx.uninitialized?.has('Math') || (!ctx.receiver && (eventDeclaresMath || refs.has('Math') || scalarLocals.has('Math'))))
        fail(n.callee.object, 'Math is shadowed by a declaration or project variable');
      if (n.arguments.length !== 1) fail(n, `Math.${n.callee.property.name} expects one argument`);
      return `mathUnary(${JSON.stringify(n.callee.property.name === 'abs' ? 'ABS' : 'ROOT')}, ${expr(n.arguments[0], ctx)})`;
    }
    if (n.type === 'CallExpression') {
      if (ctx.receiver || ctx.initializer || ctx.noCalls) fail(n, 'Nested method calls and calls in field initializers are unsupported');
      const m = n.callee;
      if (n.optional || m.type !== 'MemberExpression' || m.computed || m.optional || m.object.type !== 'Identifier' || !refs.has(m.object.name)) fail(n, 'Expected a direct return-method call on an initialized object');
      const receiver = refs.get(m.object.name), method = receiver.info.methods.get(m.property.name);
      if (!method || method.value.body.body.length !== 1 || method.value.body.body[0].type !== 'ReturnStatement') fail(n, 'Expected a return method');
      if (method.value.params.length) fail(n, 'Return methods with arguments require a direct scalar assignment');
      if (n.arguments.length) fail(n, 'Wrong method argument count');
      return `(${expr(method.value.body.body[0].argument, { receiver })})`;
    }
    if (n.type === 'UnaryExpression' && n.operator === '-') return `(-1 * ${expr(n.argument, ctx)})`;
    if (n.type === 'BinaryExpression' && ['+', '-', '*', '/', '**'].includes(n.operator)) return `(${expr(n.left, ctx)} ${n.operator} ${expr(n.right, ctx)})`;
    if (n.type === 'BinaryExpression' && n.operator === '%') return `modulo(${expr(n.left, ctx)}, ${expr(n.right, ctx)})`;
    fail(n, 'Unsupported OOP expression');
  };
  const assignField = (node, ctx) => {
    const f = field(node.left, ctx);
    if (!['=', '+=', '-=', '*=', '/=', '%='].includes(node.operator)) fail(node, 'Unsupported field assignment');
    const right = expr(node.right, ctx);
    const value = node.operator === '=' ? right : `(listItem(${JSON.stringify(f.spec.id)}, ${f.receiver.name}) ${node.operator[0]} ${right})`;
    outputs.push(`replaceListItem(listRef(${JSON.stringify(f.spec.id)}), ${f.receiver.name}, ${value});`);
  };
  function isFieldWrite(node) {
    return (node.type === 'AssignmentExpression' && node.left.type === 'MemberExpression') ||
      (node.type === 'UpdateExpression' && node.argument.type === 'MemberExpression');
  }
  function isMethodStatement(node) {
    if (node.type === 'ExpressionStatement') {
      if (isFieldWrite(node.expression) || isAction(node.expression)) return true;
      if (node.expression.type === 'AssignmentExpression' && node.expression.left.type === 'Identifier') return true;
      if (node.expression.type === 'UpdateExpression' && node.expression.argument.type === 'Identifier') return true;
      if (loopApi(node.expression)) {
        return true;
      }
      if (!isRepeat(node.expression)) return false;
      const callback = node.expression.arguments[1];
      return !node.expression.optional && node.expression.arguments.length === 2 && callback?.type === 'ArrowFunctionExpression' && !callback.async && callback.params.length === 0 && callback.body.type === 'BlockStatement' && callback.body.body.every(isMethodStatement);
    }
    return node.type === 'IfStatement' && node.consequent.type === 'BlockStatement' &&
      (!node.alternate || node.alternate.type === 'BlockStatement' || node.alternate.type === 'IfStatement') &&
      node.consequent.body.every(isMethodStatement) && (!node.alternate ||
        (node.alternate.type === 'IfStatement' ? isMethodStatement(node.alternate) : node.alternate.body.every(isMethodStatement)));
  }
  const updateField = (node, ctx) => {
    const f = field(node.argument, ctx);
    const operator = node.operator === '++' ? '+' : '-';
    outputs.push(`replaceListItem(listRef(${JSON.stringify(f.spec.id)}), ${f.receiver.name}, (listItem(${JSON.stringify(f.spec.id)}, ${f.receiver.name}) ${operator} 1));`);
  };
  const action = (node, ctx) => {
    const name = node.callee.name;
    if (classes.has(name) || refs.has(name) || ctx.params?.has(name) || ctx.uninitialized?.has(name)) fail(node.callee, `Action ${name} is shadowed by a declaration`);
    if (kind !== 'actors' && ['nextCostume', 'previousCostume'].includes(name)) fail(node, `${name} requires an actor`);
    if (node.arguments.length !== actions.get(name)) fail(node, `Wrong argument count for ${name}`);
    return `${name}(${node.arguments.map(arg => expr(arg, ctx)).join(', ')});`;
  };
  // OOP conditions are deliberately narrower than JavaScript truthiness:
  // `!` may wrap only comparisons or logical combinations of comparisons.
  // Negate the boolean result, not the comparison operator: comparisons can
  // be unordered (for example when an operand is NaN).
  const comparison = (node, ctx, negated = false) => {
    if (node.type === 'UnaryExpression' && node.operator === '!')
      return comparison(node.argument, ctx, !negated);
    if (node.type === 'Literal' && typeof node.value === 'boolean')
      return `boolValue(${JSON.stringify((negated ? !node.value : node.value) ? 'TRUE' : 'FALSE')})`;
    if (node.type === 'LogicalExpression' && ['&&', '||'].includes(node.operator)) {
      const operator = negated ? (node.operator === '&&' ? '||' : '&&') : node.operator;
      return `(${comparison(node.left, ctx, negated)} ${operator} ${comparison(node.right, ctx, negated)})`;
    }
    if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && ['equals', 'notEquals'].includes(node.callee.name)) {
      if (node.arguments.length !== 2) fail(node, `${node.callee.name} expects two arguments`);
      const value = `${node.callee.name}(${expr(node.arguments[0], ctx)}, ${expr(node.arguments[1], ctx)})`;
      return negated ? `boolNot(${value})` : value;
    }
    if (node.type !== 'BinaryExpression' || !['<', '<=', '>', '>='].includes(node.operator))
      fail(node, 'OOP condition requires a numeric comparison, equals/notEquals, logical combination, or ! of those conditions');
    const value = `(${expr(node.left, ctx)} ${node.operator} ${expr(node.right, ctx)})`;
    return negated ? `boolNot(${value})` : value;
  };
  const validateMethodStatement = (statement, ctx) => {
    if (statement.type === 'IfStatement') {
      comparison(statement.test, ctx);
      statement.consequent.body.forEach(s => validateMethodStatement(s, ctx));
      if (statement.alternate?.type === 'IfStatement') validateMethodStatement(statement.alternate, ctx);
      else if (statement.alternate) statement.alternate.body.forEach(s => validateMethodStatement(s, ctx));
      return;
    }
    const e = statement.expression;
    const target = e.type === 'AssignmentExpression' ? e.left : e.type === 'UpdateExpression' ? e.argument : null;
    if (target?.type === 'Identifier') {
      if (!ctx.locals?.has(target.name)) fail(target, 'Only method local variables can be assigned');
      if (ctx.locals.get(target.name)) fail(target, 'Cannot assign to a const local');
      if (e.type === 'AssignmentExpression') {
      if (!['=', '+=', '-=', '*=', '/=', '%='].includes(e.operator)) fail(e, 'Unsupported local assignment');
        expr(e.right, ctx);
      }
    } else if (isRepeat(e)) {
      if (ctx.params?.has(e.callee.name) || ctx.uninitialized?.has(e.callee.name) || classes.has(e.callee.name)) fail(e.callee, `Action ${e.callee.name} is shadowed by a declaration`);
      expr(e.arguments[0], ctx);
      e.arguments[1].body.body.forEach(s => validateMethodStatement(s, ctx));
    } else if (loopApi(e)) {
      if (ctx.params?.has(e.callee.name) || ctx.uninitialized?.has(e.callee.name) || classes.has(e.callee.name))
        fail(e.callee, `Action ${e.callee.name} is shadowed by a declaration`);
      const callback = loopCallback(e);
      if (e.callee.name === 'waitUntil') {
        if (e.arguments.length !== 1) fail(e, 'waitUntil requires one condition');
        comparison(e.arguments[0], ctx);
      } else {
        const expected = e.callee.name === 'forever' ? 1 : 2;
        if (e.arguments.length !== expected || callback?.type !== 'ArrowFunctionExpression' || callback.async || callback.params.length || callback.body.type !== 'BlockStatement') fail(e, `${e.callee.name} requires a synchronous callback`);
        if (e.callee.name === 'repeatUntil') comparison(e.arguments[0], ctx);
        callback.body.body.forEach(s => validateMethodStatement(s, ctx));
      }
    } else if (isAction(e)) action(e, ctx);
    else if (e.type === 'UpdateExpression') field(e.argument, ctx);
    else {
      if (!['=', '+=', '-=', '*=', '/=', '%='].includes(e.operator)) fail(e, 'Unsupported field assignment');
      field(e.left, ctx);
      expr(e.right, ctx);
    }
  };
  const emitMethodStatement = (statement, ctx) => {
    if (statement.type === 'IfStatement') {
      outputs.push(`if (${comparison(statement.test, ctx)}) {`);
      statement.consequent.body.forEach(s => emitMethodStatement(s, ctx));
      if (statement.alternate) {
        outputs.push('} else {');
        if (statement.alternate.type === 'IfStatement') emitMethodStatement(statement.alternate, ctx);
        else statement.alternate.body.forEach(s => emitMethodStatement(s, ctx));
      }
      outputs.push('}');
      return;
    }
    const e = statement.expression;
    const target = e.type === 'AssignmentExpression' ? e.left : e.type === 'UpdateExpression' ? e.argument : null;
    if (target?.type === 'Identifier') {
      const name = ctx.params.get(target.name);
      if (e.type === 'UpdateExpression') outputs.push(`${name} += ${e.operator === '++' ? '1' : '-1'};`);
      else {
        const right = expr(e.right, ctx);
        if (['=', '+='].includes(e.operator)) outputs.push(`${name} ${e.operator} ${right};`);
        else outputs.push(`${name} = (${name} ${e.operator[0]} ${right});`);
      }
    } else if (isRepeat(e)) {
      outputs.push(`repeat(${expr(e.arguments[0], ctx)}, () => {`);
      e.arguments[1].body.body.forEach(s => emitMethodStatement(s, ctx));
      outputs.push('});');
    } else if (loopApi(e)) {
      const name = e.callee.name;
      if (name === 'waitUntil') outputs.push(`waitUntil(${comparison(e.arguments[0], ctx)});`);
      else {
        const callback = loopCallback(e);
        if (name === 'repeatUntil') outputs.push(`repeatUntil(${comparison(e.arguments[0], ctx)}, () => {`);
        else outputs.push(`${name}(() => {`);
        callback.body.body.forEach(s => emitMethodStatement(s, ctx));
        outputs.push('});');
      }
    } else if (isAction(e)) outputs.push(action(e, ctx));
    else if (e.type === 'UpdateExpression') updateField(e, ctx);
    else assignField(e, ctx);
  };
  for (const info of classes.values()) {
    const receiver = { name: '1', info };
    const initializedFields = new Set();
    for (const [name, f] of info.fields) {
      if (f.init) {
        expr(f.init, { receiver, initializer: true, initializedFields });
        initializedFields.add(name);
      }
    }
    for (const method of info.methods.values()) {
      const params = new Map(method.value.params.map(p => [p.name, '0']));
      const locals = new Map();
      const uninitialized = new Set(method.value.body.body.flatMap(s => s.type === 'VariableDeclaration' ? s.declarations.filter(d => d.id.type === 'Identifier').map(d => d.id.name) : []));
      const constructorFields = method.kind === 'constructor' ? new Set(initializedFields) : null;
      for (const s of method.value.body.body) {
        if (s.type === 'ReturnStatement') { expr(s.argument, { receiver, params }); continue; }
        if (s.type === 'VariableDeclaration') {
          if (constructorFields && constructorFields.size < info.fields.size) fail(s, 'Initialize constructor-created fields with direct assignments before other statements');
          if (!['let', 'const'].includes(s.kind)) fail(s, 'Method locals require let or const');
          for (const declaration of s.declarations) {
            if (declaration.id.type !== 'Identifier' || !declaration.init || params.has(declaration.id.name) || classes.has(declaration.id.name) || actions.has(declaration.id.name) || ['repeat', 'repeatTimes'].includes(declaration.id.name)) fail(declaration, 'Invalid or duplicate method local');
            expr(declaration.init, { receiver, params, uninitialized });
            params.set(declaration.id.name, '0');
            locals.set(declaration.id.name, s.kind === 'const');
            uninitialized.delete(declaration.id.name);
          }
          continue;
        }
        if (constructorFields && constructorFields.size < info.fields.size) {
          const e = s.type === 'ExpressionStatement' && s.expression;
          const left = e?.type === 'AssignmentExpression' && e.operator === '=' && e.left;
          if (!left || left.type !== 'MemberExpression' || left.object.type !== 'ThisExpression' || left.computed || left.property.type !== 'Identifier' || constructorFields.has(left.property.name) || !info.fields.has(left.property.name))
            fail(s, 'Initialize constructor-created fields with direct assignments before other statements');
          expr(e.right, { receiver, params, uninitialized, constructorInit: true, initializedFields: constructorFields });
          constructorFields.add(left.property.name);
        } else validateMethodStatement(s, { receiver, params, locals, uninitialized });
      }
      if (constructorFields && constructorFields.size < info.fields.size) fail(method, 'Constructor-created fields must be initialized');
    }
  }
  const emitMethodBody = (method, receiver, params) => {
    const ctx = { receiver, params, locals: new Map() };
    for (const statement of method.value.body.body) {
      if (statement.type === 'VariableDeclaration') {
        for (const declaration of statement.declarations) {
          const value = expr(declaration.init, ctx), name = temp();
          outputs.push(`${name} = ${value};`);
          params.set(declaration.id.name, name);
          ctx.locals.set(declaration.id.name, statement.kind === 'const');
        }
      } else emitMethodStatement(statement, ctx);
    }
  };
  const invoke = (method, receiver, args, caller, call) => {
    if (args.length !== method.value.params.length) fail(call, 'Wrong method argument count');
    const params = new Map();
    method.value.params.forEach((p, i) => { const v = temp(); outputs.push(`${v} = ${expr(args[i], caller)};`); params.set(p.name, v); });
    emitMethodBody(method, receiver, params);
  };
  const directReturn = n => {
    if (n.type !== 'CallExpression' || n.optional || n.callee.type !== 'MemberExpression') return null;
    const m = n.callee;
    if (m.computed || m.optional || m.object.type !== 'Identifier' || !refs.has(m.object.name)) return null;
    const receiver = refs.get(m.object.name), method = receiver.info.methods.get(m.property.name);
    if (!method || method.value.body.body[0]?.type !== 'ReturnStatement' || !method.value.params.length) return null;
    if (n.arguments.length !== method.value.params.length) fail(n, 'Wrong method argument count');
    const params = new Map();
    for (let i = 0; i < n.arguments.length; i++) {
      const value = expr(n.arguments[i], { noCalls: true });
      const name = temp();
      outputs.push(`${name} = ${value};`);
      params.set(method.value.params[i].name, name);
    }
    return expr(method.value.body.body[0].argument, { receiver, params });
  };
  const lowerEventStatement = (statement, nested = false) => {
    if (statement.type === 'IfStatement') {
      if (statement.consequent.type !== 'BlockStatement' || (statement.alternate && !['BlockStatement', 'IfStatement'].includes(statement.alternate.type)))
        fail(statement, 'If branches must use braces');
      outputs.push(`if (${comparison(statement.test, {})}) {`);
      statement.consequent.body.forEach(s => lowerEventStatement(s, true));
      if (statement.alternate) {
        outputs.push('} else {');
        if (statement.alternate.type === 'IfStatement') lowerEventStatement(statement.alternate, true);
        else statement.alternate.body.forEach(s => lowerEventStatement(s, true));
      }
      outputs.push('}');
      return;
    }
    if (statement.type === 'ExpressionStatement' && statement.expression.type === 'CallExpression' &&
        statement.expression.callee.type === 'Identifier' && ['repeat', 'repeatTimes'].includes(statement.expression.callee.name)) {
      const call = statement.expression;
      const callback = call.arguments[1];
      if (call.optional || call.arguments.length !== 2 || callback?.type !== 'ArrowFunctionExpression' || callback.async || callback.params.length || callback.body.type !== 'BlockStatement')
        fail(call, 'Expected repeat(count, () => { ... })');
      outputs.push(`repeat(${expr(call.arguments[0])}, () => {`);
      callback.body.body.forEach(s => lowerEventStatement(s, true));
      outputs.push('});');
      return;
    }
    if (statement.type === 'ExpressionStatement' && loopApi(statement.expression)) {
      const call = statement.expression, name = call.callee.name;
      if (name === 'waitUntil') {
        if (call.arguments.length !== 1) fail(call, 'waitUntil requires one condition');
        outputs.push(`waitUntil(${comparison(call.arguments[0], {})});`);
      } else {
        const callback = loopCallback(call), expected = name === 'forever' ? 1 : 2;
        if (call.arguments.length !== expected || callback?.type !== 'ArrowFunctionExpression' || callback.async || callback.params.length || callback.body.type !== 'BlockStatement') fail(call, `${name} requires a synchronous callback`);
        if (name === 'repeatUntil') outputs.push(`repeatUntil(${comparison(call.arguments[0], {})}, () => {`);
        else outputs.push(`${name}(() => {`);
        callback.body.body.forEach(s => lowerEventStatement(s, true));
        outputs.push('});');
      }
      return;
    }
    if (statement.type === 'VariableDeclaration') {
      if (nested) fail(statement, 'Object declarations inside branches or loops are unsupported');
      if (!['let', 'const'].includes(statement.kind)) fail(statement, 'Object references require let or const');
      for (const d of statement.declarations) {
        if (d.id.type !== 'Identifier' || refs.has(d.id.name) || scalarLocals.has(d.id.name) || globals.has(d.id.name) || classes.has(d.id.name)) fail(d, 'Invalid or duplicate local variable');
        const name = temp();
        if (d.init?.type === 'NewExpression') {
          if (d.init.callee.type !== 'Identifier' || !classes.has(d.init.callee.name)) fail(d.init, 'Unknown class');
          if (++allocations > 256) fail(d.init, 'OOP instance limit exceeded (256)');
          const info = classes.get(d.init.callee.name), receiver = { name, info, constant: statement.kind === 'const' };
          const ctor = info.methods.get('constructor');
          if ((!ctor && d.init.arguments.length) || (ctor && d.init.arguments.length !== ctor.value.params.length)) fail(d.init, 'Wrong constructor argument count');
          const args = d.init.arguments.map(arg => { const v = temp(); outputs.push(`${v} = ${expr(arg)};`); return v; });
          // The receiver index is the next one-based row in its class's field tables.
          info.count = (info.count || 0) + 1;
          outputs.push(`${name} = ${info.count};`);
          for (const f of info.fields.values()) outputs.push(`appendList(${JSON.stringify(f.id)}, 0);`);
          const initializedFields = new Set();
          for (const [fieldName, f] of info.fields) {
            if (f.init) {
              outputs.push(`replaceListItem(listRef(${JSON.stringify(f.id)}), ${name}, ${expr(f.init, { receiver, initializer: true, initializedFields })});`);
              initializedFields.add(fieldName);
            }
          }
          if (ctor) {
            const params = new Map(ctor.value.params.map((p, i) => [p.name, args[i]]));
            emitMethodBody(ctor, receiver, params);
          }
          refs.set(d.id.name, receiver);
        } else if (d.init?.type === 'Identifier' && refs.has(d.init.name)) {
          const other = refs.get(d.init.name); outputs.push(`${name} = ${other.name};`); refs.set(d.id.name, { name, info: other.info, constant: statement.kind === 'const' });
        } else if (d.init) {
          const value = directReturn(d.init) ?? expr(d.init);
          outputs.push(`${name} = ${value};`);
          scalarLocals.set(d.id.name, { name, constant: statement.kind === 'const' });
        } else fail(d, 'Local variables require an initializer');
      }
      return;
    }
    const e = statement.expression;
    if (statement.type !== 'ExpressionStatement') fail(statement, 'OOP events support only straight-line statements');
    if (isAction(e)) { outputs.push(action(e, {})); return; }
    if (e.type === 'AssignmentExpression' && e.operator === '=' && e.left.type === 'Identifier' && refs.has(e.left.name)) {
      const left = refs.get(e.left.name), right = e.right.type === 'Identifier' && refs.get(e.right.name);
      if (!right || left.info !== right.info || left.constant) fail(e, 'Object assignment requires a mutable reference of the same class');
      outputs.push(`${left.name} = ${right.name};`); return;
    }
    if (e.type === 'AssignmentExpression' && e.left.type === 'MemberExpression') { assignField(e, {}); return; }
    if (e.type === 'UpdateExpression' && e.argument.type === 'MemberExpression') { updateField(e, {}); return; }
    if (e.type === 'UpdateExpression' && e.argument.type === 'Identifier' && globals.has(e.argument.name) && !refs.has(e.argument.name)) {
      outputs.push(`${e.argument.name} += ${e.operator === '++' ? '1' : '-1'};`); return;
    }
    if (e.type === 'UpdateExpression' && e.argument.type === 'Identifier' && scalarLocals.has(e.argument.name)) {
      const local = scalarLocals.get(e.argument.name);
      if (local.constant) fail(e.argument, 'Cannot assign to a const local');
      outputs.push(`${local.name} += ${e.operator === '++' ? '1' : '-1'};`); return;
    }
    if (e.type === 'AssignmentExpression' && e.left.type === 'Identifier' && scalarLocals.has(e.left.name) && ['=', '+=', '-=', '*=', '/=', '%='].includes(e.operator)) {
      const local = scalarLocals.get(e.left.name);
      if (local.constant) fail(e.left, 'Cannot assign to a const local');
      const right = e.operator === '=' ? (directReturn(e.right) ?? expr(e.right)) : expr(e.right);
      if (['=', '+='].includes(e.operator)) outputs.push(`${local.name} ${e.operator} ${right};`);
      else outputs.push(`${local.name} = (${local.name} ${e.operator[0]} ${right});`);
      return;
    }
    if (e.type === 'AssignmentExpression' && e.left.type === 'Identifier' && globals.has(e.left.name) && ['=', '+=', '-=', '*=', '/=', '%='].includes(e.operator)) {
      const right = e.operator === '=' ? (directReturn(e.right) ?? expr(e.right)) : expr(e.right);
      if (['=', '+='].includes(e.operator)) outputs.push(`${e.left.name} ${e.operator} ${right};`);
      else outputs.push(`${e.left.name} = (${e.left.name} ${e.operator[0]} ${right});`);
      return;
    }
    if (e.type === 'CallExpression' && e.callee.type === 'MemberExpression') {
      const m = e.callee;
      if (m.computed || m.object.type !== 'Identifier' || !refs.has(m.object.name)) fail(m, 'Expected a direct method call on an initialized object');
      const receiver = refs.get(m.object.name), method = receiver.info.methods.get(m.property.name);
      if (!method || m.property.name === 'constructor') fail(m, 'Unknown instance method');
      if (method.value.body.body[0]?.type === 'ReturnStatement') fail(e, 'Return method must be used as an expression');
      invoke(method, receiver, e.arguments, {}, e); return;
    }
    fail(statement, 'Unsupported OOP statement');
  };
  callback.body.body.forEach(statement => lowerEventStatement(statement));
  const augmented = structuredClone(project);
  augmented.variables ||= {};
  const expected = [...lists.map(v => ({ id: v.id, kind: 'list' })), ...generated.map(s => ({ id: s.slice(4, s.indexOf(' =')), kind: 'scalar' }))];
  for (const item of expected) {
    const existing = augmented.variables[item.id];
    const collision = Object.entries(augmented.variables).some(([id, v]) => v.name === item.id && id !== item.id);
    if (collision || (existing && (existing.name !== item.id || !existing.is_global || (existing.type === 'list') !== (item.kind === 'list') || JSON.stringify(existing.value) !== (item.kind === 'list' ? '[]' : '0')))) fail(ast, `OOP generated variable conflict: ${item.id}`);
  }
  for (const list of lists) augmented.variables[list.id] ||= { ...list, type: 'list', is_global: true, value: [] };
  const ordinary = ast.body.filter(n => n.type === 'VariableDeclaration').map(n => text.slice(n.start, n.end));
  const code = [...ordinary, ...generated, `onStart(() => {`, ...lists.map(l => `clearList(${JSON.stringify(l.id)});`), ...outputs, `});`].join('\n');
  const program = parsePlain(augmented, kind, entityId, code);
  const oopStart = program.entities[0].scripts[0];
  let eventIndex = 0;
  program.entities[0].scripts = ast.body.filter(n => n.type === 'ExpressionStatement')
    .map(n => n === starts[0] ? oopStart : otherEvents[eventIndex++]);
  require('./validate-control').validateControl(program);
  for (const item of expected) {
    const entry = program.variables.find(v => v.name === item.id);
    if (entry) entry.id = item.id;
  }
  for (const list of lists) {
    const entry = program.variables.find(v => v.id === list.id);
    if (entry) Object.assign(entry, list);
  }
  return program;
}

module.exports = { lowerOop };
