'use strict';
const path = require('node:path');

// Load the parser from the configured toolkit, not the extension installation.
function getParser(vscode) {
  const root = vscode.workspace.getConfiguration('kitten4').get('toolkitPath');
  const roots = [root, ...(vscode.workspace.workspaceFolders || []).map(f => f.uri.fsPath), path.resolve(__dirname, '..')].filter(Boolean);
  for (const dir of roots) {
    try { return require(require.resolve('acorn', { paths: [dir] })); } catch { /* Try the next workspace. */ }
  }
}

function parse(text, parser) {
  try { return parser.parse(text, { ecmaVersion: 2022 }); } catch { return null; }
}

function classInfo(ast) {
  const result = new Map();
  for (const node of ast.body) {
    if (node.type !== 'ClassDeclaration' || !node.id || node.superClass) continue;
    const members = [], methods = new Map(); let constructor = [];
    let valid = true;
    for (const member of node.body.body) {
      if (member.static || member.computed || member.key.type !== 'Identifier') { valid = false; break; }
      const name = member.key.name;
      if (member.type === 'PropertyDefinition') members.push({ name, kind: 'field' });
      else if (member.type === 'MethodDefinition' && member.kind === 'constructor') {
        if (member.value.params.some(p => p.type !== 'Identifier')) { valid = false; break; }
        constructor = member.value.params.map(p => p.name);
      } else if (member.type === 'MethodDefinition' && member.kind === 'method' && !member.value.async && !member.value.generator && member.value.params.every(p => p.type === 'Identifier')) {
        const params = member.value.params.map(p => p.name); methods.set(name, params); members.push({ name, kind: 'method', params });
      } else { valid = false; break; }
    }
    if (valid) result.set(node.id.name, { name: node.id.name, members, methods, constructor, node });
  }
  return result;
}

function receiverClass(ast, classes, receiver, offset) {
  if (receiver === 'this') {
    for (const info of classes.values()) for (const m of info.node.body.body) {
      if (m.type === 'MethodDefinition' && m.value.body.start <= offset && offset <= m.value.body.end) return info;
    }
    return;
  }
  // Infer only direct declarations inside the active onStart body. Any write
  // invalidates the inferred reference, including writes in nested branches.
  const event = ast.body.find(n => n.type === 'ExpressionStatement' && n.expression.type === 'CallExpression' && n.expression.callee.type === 'Identifier' && n.expression.callee.name === 'onStart' && n.expression.arguments[0]?.body?.start <= offset && n.expression.arguments[0]?.body?.end >= offset);
  if (!event) return;
  const body = event.expression.arguments[0].body;
  const refs = new Map();
  for (const stmt of body.body) {
    if (stmt.start >= offset) break;
    if (stmt.type !== 'VariableDeclaration' || !['let', 'const'].includes(stmt.kind)) continue;
    for (const d of stmt.declarations) {
      if (d.id.type !== 'Identifier') continue;
      let info;
      if (d.init?.type === 'NewExpression' && d.init.callee.type === 'Identifier') info = classes.get(d.init.callee.name);
      else if (d.init?.type === 'Identifier') info = refs.get(d.init.name);
      if (info) refs.set(d.id.name, info);
    }
  }
  let hasWrite = false;
  function invalidate(node) {
    if (!node || typeof node !== 'object' || node.start >= offset) return;
    if (node.type === 'AssignmentExpression' && node.left.type === 'Identifier') hasWrite = true;
    if (node.type === 'UpdateExpression' && node.argument.type === 'Identifier') hasWrite = true;
    for (const value of Object.values(node)) if (Array.isArray(value)) value.forEach(invalidate); else if (value && typeof value === 'object') invalidate(value);
  }
  invalidate(body);
  if (hasWrite) return;
  return refs.get(receiver);
}

function memberContext(text, offset, parser) {
  const before = text.slice(0, offset);
  const match = /\b(this|[A-Za-z_$][\w$]*)\.([A-Za-z_$][\w$]*)?$/.exec(before);
  if (!match) return;
  const start = offset - (match[2]?.length || 0);
  const normalized = text.slice(0, start) + '__kitten_member__' + text.slice(offset);
  const ast = parse(normalized, parser); if (!ast) return { member: true };
  const classes = classInfo(ast), info = receiverClass(ast, classes, match[1], start);
  return { member: true, info };
}

function classContext(text, offset, parser) {
  const match = /\bnew\s+([\w$]*)$/.exec(text.slice(0, offset)); if (!match) return;
  const start = offset - match[1].length;
  const ast = parse(text.slice(0, start) + '__KittenClass__()' + text.slice(offset), parser);
  return ast ? [...classInfo(ast).values()] : [];
}

function oopSignature(text, offset, call, parser) {
  let ast = parse(text, parser);
  // While a call is being typed, its closing parenthesis may not exist yet.
  // Only use a repaired source when inserting closers at the cursor parses it.
  for (let count = 1; !ast && count <= 8; count++) {
    ast = parse(text.slice(0, offset) + ')'.repeat(count) + text.slice(offset), parser);
  }
  if (!ast) return;
  const classes = classInfo(ast);
  if (call.receiver) {
    const info = receiverClass(ast, classes, call.receiver, offset);
    const params = info?.methods.get(call.name);
    return params && { name: `${call.receiver}.${call.name}`, params, argument: call.argument };
  }
  if (call.isNew && classes.has(call.name)) return { name: `new ${call.name}`, params: classes.get(call.name).constructor, argument: call.argument };
}

module.exports = { getParser, memberContext, classContext, oopSignature };
