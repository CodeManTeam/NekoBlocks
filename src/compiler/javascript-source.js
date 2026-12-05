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

function parseJavaScript(project, kind, entityId, text) {
  return (
    lowerOop(project, kind, entityId, text, parsePlainJavaScript) ??
    parsePlainJavaScript(project, kind, entityId, text)
  );
}

function parsePlainJavaScript(project, kind, entityId, text) {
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
  const expression = (node, scope) => {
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
        : { type: 'variable', ...ref(node) };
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
    fail(node, 'Unsupported expression');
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
          'Condition is too complex to preserve short-circuit semantics',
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
          'Condition expansion is too large to preserve short-circuit semantics',
        );
      for (const child of Object.values(value)) count(child);
    };
    count(result);
    return result;
  };
  const body = (nodes, scope) => {
    const result = nodes.map((node) => statement(node, scope));
    const terminals = extensions.flatMap((e) => e.terminalTypes || []);
    for (let i = 0; i < result.length - 1; i++)
      if (terminals.includes(result[i].type))
        fail(nodes[i], `${result[i].type} must be the final statement`);
    return result;
  };
  const statement = (node, scope) => {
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
    if (node.type !== 'ExpressionStatement')
      fail(node, 'Unsupported statement');
    const expr = node.expression;
    if (expr.type === 'UpdateExpression' && expr.argument.type === 'Identifier') {
      if (scope.has(expr.argument.name))
        fail(expr.argument, 'Function parameters cannot be assigned');
      return {
        type: 'change',
        ...ref(expr.argument),
        value: { type: 'number', value: expr.operator === '++' ? 1 : -1 },
      };
    }
    if (
      expr.type === 'AssignmentExpression' &&
      ['=', '+=', '-=', '*=', '/=', '%='].includes(expr.operator)
    ) {
      if (scope.has(expr.left.name))
        fail(expr.left, 'Function parameters cannot be assigned');
      const variable = ref(expr.left);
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
        ...(functions.size
          ? {
              functions: [...functions].map(([name, fn]) => ({
                name,
                parameters: fn.params,
                body: body(fn.node.body.body, new Set(fn.params)),
              })),
            }
          : {}),
      },
    ],
  };
  require('./validate-control').validateControl(program);
  return program;
}
module.exports = { parseJavaScript };
