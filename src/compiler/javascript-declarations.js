'use strict';

const { extensions } = require('../blocks/block-extensions');
const { FACE_PREDICATES } = require('../shared/face-predicates');

function collectDeclarations(ast, variables, byName, fail) {
  const functions = new Map();
  const reserved = new Set([
    'onStart',
    'onClick',
    'onMessage',
    'onBackdropChange',
    'onCloneStart',
    'cloneActor',
    'broadcastAndWait',
    'switchScreen',
    'keyPressed',
    'keyReleased',
    'touchingMouse',
    'collides',
    'touchingColor',
    'mouseDown',
    'mouseClick',
    'mouseUp',
    'currentTime',
    'mouseX',
    'mouseY',
    'captureFace',
    'faceAge',
    'faceEmotion',
    'faceShape',
    'cameraOn',
    'cameraOff',
    'cameraOpacity',
    'cameraMotion',
    ...Object.keys(FACE_PREDICATES),
    ...extensions.flatMap((e) => e.reserved || []),
    'repeat',
    'repeatTimes',
    'forever',
    'warp',
    'stop',
    'selfAttribute',
    'actorAttribute',
    'getVar',
    'setVar',
    'changeVar',
    'listLength',
    'listItem',
    'listFirstValue',
    'listLast',
    'deleteListLast',
    'appendList',
    'insertList',
    'clearList',
    'deleteListItem',
    'deleteListFirst',
    'equals',
    'modulo',
    'bitAnd8',
    'bitOr8',
    'bitXor8',
    'bitAnd16',
    'bitOr16',
    'bitXor16',
    'bitAnd32',
    'bitOr32',
    'bitXor32',
    'evenParity8',
    'fillBytes',
    'copyBytes',
    'readMemoryByte',
    'memoryByte',
    'writeMemoryByte',
    'fillMemoryBytes',
    'copyMemoryBytes',
    'bitNot16',
    'shiftLeft16',
    'shiftRight16',
    'bitNot32',
    'shiftLeft32',
    'shiftRight32',
    'random',
    'sin',
    'cos',
    'tan',
    'asin',
    'acos',
    'atan',
    'joinText',
    'answer',
    'username',
    'cloudValue',
    'cloudListLength',
    'setCloud',
    'appendCloudList',
    'prependCloudList',
    'deleteCloudList',
    'deleteCloudLast',
    'clearCloudList',
    'showCloudList',
    'hideCloudList',
    'showRanking',
    'hideRanking',
    'setEffect',
    'setFillColor',
    'showVar',
    'hideVar',
    'ask',
    'setCostume',
    'nextCostume',
    'previousCostume',
    'setLayer',
    'penUp',
    'penDown',
    'clearDrawing',
    'appear',
    'disappear',
    'wait',
    'pointTowards',
    'goForward',
    'moveSteps',
    'rotate',
    'turn',
    'changeX',
    'changeY',
    'setScale',
    'setPenSize',
    'setPenColor',
    'moveTo',
  ]);
  const declared = new Set();
  for (const item of ast.body)
    if (item.type === 'VariableDeclaration') {
      if (item.kind !== 'let')
        fail(item, 'Only top-level let declarations are supported');
      for (const declaration of item.declarations) {
        const name = declaration.id.name;
        if (
          declaration.id.type !== 'Identifier' ||
          reserved.has(name) ||
          declared.has(name)
        )
          fail(
            declaration,
            'Variable name conflicts with an API or declaration',
          );
        const init = declaration.init;
        const value =
          init?.type === 'Literal' && typeof init.value === 'number'
            ? init.value
            : init?.type === 'UnaryExpression' &&
                init.operator === '-' &&
                init.argument.type === 'Literal' &&
                typeof init.argument.value === 'number'
              ? -init.argument.value
              : NaN;
        if (!Number.isFinite(value))
          fail(declaration, 'Expected a finite numeric initial value; for string, boolean, null or list initial values, declare the variable in work.json and remove this let declaration');
        const matches = byName.get(name) || [];
        if (
          matches.length > 1 ||
          (matches.length && (!matches[0].global || matches[0].kind === 'list'))
        )
          fail(
            declaration,
            `Ambiguous or non-global template variable ${name}`,
          );
        if (matches.length && matches[0].initial !== value)
          fail(
            declaration,
            `Existing variable initial value differs from template: ${name}`,
          );
        if (!matches.length) {
          const variable = { name, global: true, initial: value };
          variables.push(variable);
          byName.set(name, [variable]);
        }
        declared.add(name);
      }
    }
  for (const item of ast.body)
    if (item.type === 'FunctionDeclaration') {
      if (
        !item.id ||
        item.async ||
        item.generator ||
        item.params.some((p) => p.type !== 'Identifier')
      )
        fail(item, 'Expected a synchronous function with simple parameters');
      const name = item.id.name;
      const params = item.params.map((p) => p.name);
      if (
        reserved.has(name) ||
        byName.has(name) ||
        functions.has(name) ||
        new Set(params).size !== params.length
      )
        fail(item, 'Reserved, conflicting or duplicate function or parameter');
      functions.set(name, { node: item, params });
    }
  for (const { node, params } of functions.values())
    if (params.some((name) => reserved.has(name) || functions.has(name)))
      fail(node, 'Function parameters cannot shadow function or API names');
  functions.reserved = reserved;
  return functions;
}

module.exports = { collectDeclarations };
