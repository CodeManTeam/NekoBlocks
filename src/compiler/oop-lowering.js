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
  const classes = new Map(), refs = new Map(), globals = new Set(), generated = [], lists = [];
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
        if (!isReturn) for (const s of body) if (s.type !== 'ExpressionStatement' || s.expression.type !== 'AssignmentExpression' || s.expression.left.type !== 'MemberExpression') fail(s, 'Methods support only direct field assignments or a single return expression');
        if (info.methods.has(name)) fail(member, 'Duplicate method');
        info.methods.set(name, member);
      } else fail(member, 'Unsupported class member');
    }
    for (const [name, member] of info.methods) {
      if (info.fields.has(name)) fail(member, `Field and method cannot share the name ${name}`);
    }
  }
  const starts = ast.body.filter(n => n.type === 'ExpressionStatement' && n.expression.type === 'CallExpression' && n.expression.callee.type === 'Identifier' && n.expression.callee.name === 'onStart');
  if (starts.length !== 1) fail(ast, 'OOP requires exactly one onStart event');
  for (const n of ast.body) if (!['ClassDeclaration', 'VariableDeclaration'].includes(n.type) && n !== starts[0]) fail(n, 'OOP currently permits only one onStart event and no other scripts or functions');
  const event = starts[0].expression;
  const callback = event.arguments[0];
  if (event.arguments.length !== 1 || callback?.type !== 'ArrowFunctionExpression' || callback.async || callback.params.length || callback.body.type !== 'BlockStatement') fail(event, 'Expected onStart(() => { ... })');
  // Validate original top-level declarations without shifting their locations.
  // The plain frontend owns their rules (including template collisions).
  const mask = s => s.replace(/[^\r\n]/g, ' ');
  let declarationsOnly = text;
  for (const n of [...ast.body].reverse()) {
    if (n.type !== 'VariableDeclaration') declarationsOnly = declarationsOnly.slice(0, n.start) + mask(text.slice(n.start, n.end)) + declarationsOnly.slice(n.end);
  }
  parsePlain(project, kind, entityId, declarationsOnly);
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
      if (ctx.params?.has(n.name)) return ctx.params.get(n.name);
      if (globals.has(n.name) && !refs.has(n.name)) return n.name;
      fail(n, 'Expected a numeric parameter or declared scalar');
    }
    if (n.type === 'MemberExpression') {
      if (ctx.initializer && n.object.type !== 'ThisExpression') fail(n, 'Field initializers can only read earlier fields on this');
      const f = field(n, ctx);
      if (ctx.initializer && !ctx.initializedFields.has(n.property.name)) fail(n, 'Field initializer can only read earlier initialized fields');
      return `listItem(${JSON.stringify(f.spec.id)}, ${f.receiver.name})`;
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
    if (n.type === 'UnaryExpression' && n.operator === '-' && n.argument.type === 'Literal') return `-${expr(n.argument, ctx)}`;
    if (n.type === 'BinaryExpression' && ['+', '-', '*', '/', '**'].includes(n.operator)) return `(${expr(n.left, ctx)} ${n.operator} ${expr(n.right, ctx)})`;
    fail(n, 'Unsupported OOP expression');
  };
  const assignField = (node, ctx) => {
    const f = field(node.left, ctx);
    if (!['=', '+=', '-=', '*=', '/='].includes(node.operator)) fail(node, 'Unsupported field assignment');
    const right = expr(node.right, ctx);
    const value = node.operator === '=' ? right : `(listItem(${JSON.stringify(f.spec.id)}, ${f.receiver.name}) ${node.operator[0]} ${right})`;
    outputs.push(`replaceListItem(listRef(${JSON.stringify(f.spec.id)}), ${f.receiver.name}, ${value});`);
  };
  for (const info of classes.values()) {
    const receiver = { name: '1', info };
    const initializedFields = new Set();
    for (const [name, f] of info.fields) {
      expr(f.init, { receiver, initializer: true, initializedFields });
      initializedFields.add(name);
    }
    for (const method of info.methods.values()) {
      const params = new Map(method.value.params.map(p => [p.name, '0']));
      for (const s of method.value.body.body) {
        if (s.type === 'ReturnStatement') { expr(s.argument, { receiver, params }); continue; }
        const e = s.expression;
        if (!['=', '+=', '-=', '*=', '/='].includes(e.operator)) fail(e, 'Unsupported field assignment');
        field(e.left, { receiver });
        expr(e.right, { receiver, params });
      }
    }
  }
  const invoke = (method, receiver, args, caller, call) => {
    if (args.length !== method.value.params.length) fail(call, 'Wrong method argument count');
    const params = new Map();
    method.value.params.forEach((p, i) => { const v = temp(); outputs.push(`${v} = ${expr(args[i], caller)};`); params.set(p.name, v); });
    const ctx = { receiver, params };
    for (const statement of method.value.body.body) {
      const e = statement.expression;
      if (statement.type !== 'ExpressionStatement' || e.type !== 'AssignmentExpression' || e.left.type !== 'MemberExpression') fail(statement, 'Methods support only direct field assignments');
      assignField(e, ctx);
    }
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
  for (const statement of callback.body.body) {
    if (statement.type === 'VariableDeclaration') {
      if (!['let', 'const'].includes(statement.kind)) fail(statement, 'Object references require let or const');
      for (const d of statement.declarations) {
        if (d.id.type !== 'Identifier' || refs.has(d.id.name) || globals.has(d.id.name)) fail(d, 'Invalid or duplicate object reference');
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
            outputs.push(`replaceListItem(listRef(${JSON.stringify(f.id)}), ${name}, ${expr(f.init, { receiver, initializer: true, initializedFields })});`);
            initializedFields.add(fieldName);
          }
          if (ctor) {
            const params = new Map(ctor.value.params.map((p, i) => [p.name, args[i]]));
            for (const s of ctor.value.body.body) {
              if (s.type !== 'ExpressionStatement' || s.expression.type !== 'AssignmentExpression' || s.expression.left.type !== 'MemberExpression') fail(s, 'Constructors support only direct field assignments');
              assignField(s.expression, { receiver, params });
            }
          }
          refs.set(d.id.name, receiver);
        } else if (d.init?.type === 'Identifier' && refs.has(d.init.name)) {
          const other = refs.get(d.init.name); outputs.push(`${name} = ${other.name};`); refs.set(d.id.name, { name, info: other.info, constant: statement.kind === 'const' });
        } else fail(d, 'Expected new Class(...) or an initialized object reference');
      }
      continue;
    }
    const e = statement.expression;
    if (statement.type !== 'ExpressionStatement') fail(statement, 'OOP events support only straight-line statements');
    if (e.type === 'AssignmentExpression' && e.operator === '=' && e.left.type === 'Identifier' && refs.has(e.left.name)) {
      const left = refs.get(e.left.name), right = e.right.type === 'Identifier' && refs.get(e.right.name);
      if (!right || left.info !== right.info || left.constant) fail(e, 'Object assignment requires a mutable reference of the same class');
      outputs.push(`${left.name} = ${right.name};`); continue;
    }
    if (e.type === 'AssignmentExpression' && e.left.type === 'MemberExpression') { assignField(e, {}); continue; }
    if (e.type === 'AssignmentExpression' && e.left.type === 'Identifier' && globals.has(e.left.name) && ['=', '+=', '-=', '*=', '/='].includes(e.operator)) {
      const right = e.operator === '=' ? (directReturn(e.right) ?? expr(e.right)) : expr(e.right);
      if (['=', '+='].includes(e.operator)) outputs.push(`${e.left.name} ${e.operator} ${right};`);
      else outputs.push(`${e.left.name} = (${e.left.name} ${e.operator[0]} ${right});`);
      continue;
    }
    if (e.type === 'CallExpression' && e.callee.type === 'MemberExpression') {
      const m = e.callee;
      if (m.computed || m.object.type !== 'Identifier' || !refs.has(m.object.name)) fail(m, 'Expected a direct method call on an initialized object');
      const receiver = refs.get(m.object.name), method = receiver.info.methods.get(m.property.name);
      if (!method || m.property.name === 'constructor') fail(m, 'Unknown instance method');
      if (method.value.body.body[0]?.type === 'ReturnStatement') fail(e, 'Return method must be used as an expression');
      invoke(method, receiver, e.arguments, {}, e); continue;
    }
    fail(statement, 'Unsupported OOP statement');
  }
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
