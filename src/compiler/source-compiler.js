const { validCameraTarget } = require('../shared/camera-target');
const {
  validCollisionTarget,
  validActorAttribute,
} = require('../shared/sensing-targets');
const { extensions, runHook } = require('../blocks/block-extensions');
const { FACE_PREDICATES } = require('../shared/face-predicates');
const { randomUUID } = require('node:crypto');
const { validateWorkspace } = require('../project/workspace-project');
const { escapeXml, unescapeXml } = require('../shared/xml-values');
const { validateControl } = require('./validate-control');
const { prepareVariables } = require('./source-compiler-variables');
const { ARITHMETIC } = require('./arithmetic-operators');

function compileSource(project, source, options = {}) {
  const program =
    typeof source === 'string' ? JSON.parse(source) : structuredClone(source);
  if (
    program.version !== 1 ||
    !Array.isArray(program.variables) ||
    !Array.isArray(program.entities)
  )
    throw new Error(
      'Expected source document version 1 with variables and entities',
    );
  validateControl(program);
  const output = structuredClone(project);
  const { variablesByName, variablesById } = prepareVariables(
    output,
    program,
    options,
  );

  const entitiesSeen = new Set();
  for (const entity of program.entities) {
    if (
      !entity ||
      typeof entity.id !== 'string' ||
      !Array.isArray(entity.scripts)
    )
      throw new Error('Each entity needs an id and scripts array');
    if (
      !['actors', 'scenes'].includes(entity.kind) ||
      !output.theatre[entity.kind]?.[entity.id]
    )
      throw new Error(`Unknown entity ${entity.kind}/${entity.id}`);
    const entityKey = `${entity.kind}/${entity.id}`;
    if (entitiesSeen.has(entityKey))
      throw new Error(`Duplicate entity ${entityKey}`);
    entitiesSeen.add(entityKey);
    const workspace = { blocks: {}, connections: {}, comments: {} };
    const resolveVariable = (node) => {
      if (
        !node.variableId &&
        Object.values(output.variables).filter(
          (variable) => variable.is_global && variable.name === node.name,
        ).length > 1
      )
        throw new Error(`Ambiguous variable ${node.name}; use variableId`);
      const id = node.variableId || variablesByName.get(node.name);
      const variable = output.variables[id];
      if (
        !id ||
        !variablesById.has(id) ||
        !variable ||
        (node.name && variable.name !== node.name) ||
        (!variable.is_global && variable.current_entity !== entity.id)
      )
        throw new Error(`Unknown variable ${node.name || id}`);
      return id;
    };
    const cloudVariables = output.cloud_variables || {};
    const registerMessage = (message) => {
      if (
        !output.broadcasts ||
        typeof output.broadcasts !== 'object' ||
        Array.isArray(output.broadcasts)
      )
        throw new Error(
          'Template broadcasts registry is required for messages',
        );
      const sceneId =
        entity.kind === 'scenes'
          ? entity.id
          : output.theatre.actors[entity.id].scene;
      if (
        !sceneId ||
        !output.theatre.scenes?.[sceneId] ||
        !Array.isArray(output.broadcasts[sceneId])
      )
        throw new Error(
          `Cannot register message without scene broadcasts for ${entityKey}`,
        );
      if (!output.broadcasts[sceneId].includes(message))
        output.broadcasts[sceneId].push(message);
    };
    const add = (type, fields = {}, extra = {}) => {
      const id = randomUUID();
      workspace.blocks[id] = {
        type,
        id,
        is_shadow: false,
        collapsed: false,
        disabled: false,
        deletable: true,
        movable: true,
        editable: true,
        visible: 'visible',
        location: [0, 0],
        shadows: {},
        fields,
        field_constraints: {},
        field_extra_attr: {},
        comment: null,
        mutation: '',
        parent_id: null,
        is_output: null,
        ...extra,
      };
      workspace.connections[id] = {};
      return id;
    };
    const number = (value) => {
      if (typeof value !== 'number' || !Number.isFinite(value))
        throw new Error('Numeric literals must be finite numbers');
      const id = add(
        'math_number',
        { NUM: String(value) },
        {
          is_shadow: true,
          field_constraints: {
            NUM: { min: null, max: null, precision: 0, mod: null },
          },
          is_output: null,
        },
      );
      return id;
    };
    const numberShadow = (kind = 'plain') =>
      kind === 'plain'
        ? `<shadow xmlns="" id="${randomUUID()}" type="math_number"><field name="NUM">10</field></shadow>`
        : `<shadow type="math_number" id="${randomUUID()}" visible="visible"><field constraints="-Infinity,Infinity,0," allow_text="true" name="NUM">0</field></shadow>`;
    const expression = (node, parent, input, scope = new Set()) => {
      let id;
      if (node.type === 'callValue') {
        const parameters = signatures.get(node.name);
        if (!nativeReturnFunctions.has(node.name) || !parameters || !Array.isArray(node.args) || node.args.length !== parameters.length || JSON.stringify(node.parameters) !== JSON.stringify(parameters)) throw new Error(`Invalid return function call ${node.name}`);
        id = add('procedures_2_callreturn', {NAME:node.name}, {
          mutation:`<mutation name="${escapeXml(node.name)}">${parameters.map(name => `<procedures_2_parameter_shadow name="${escapeXml(name)}"/>`).join('')}</mutation>`,
          shadows:Object.fromEntries(parameters.map((_, index) => [`ARG${index}`, numberShadow('text')])),
        });
        node.args.forEach((arg, index) => expression(arg, id, `ARG${index}`, scope));
      } else if (node.type === 'number') id = number(node.value);
      else if (node.type === 'controllerNumber') {
        if (typeof node.value !== 'number' || !Number.isFinite(node.value))
          throw new Error('Controller values must be finite numbers');
        const constraints =
          node.constraints === undefined
            ? { min: 0, max: 200, precision: 0, mod: null }
            : node.constraints;
        if (
          !constraints ||
          typeof constraints !== 'object' ||
          Array.isArray(constraints) ||
          Object.keys(constraints).some(
            (k) => !['min', 'max', 'precision', 'mod'].includes(k),
          ) ||
          Object.entries(constraints).some(([k, v]) =>
            k === 'mod'
              ? v !== null && typeof v !== 'boolean' && typeof v !== 'string'
              : v !== null && (typeof v !== 'number' || !Number.isFinite(v)),
          )
        )
          throw new Error('Invalid controller constraints');
        id = add(
          'controller_shadow',
          { NUM: String(node.value) },
          {
            is_shadow: true,
            field_constraints: { NUM: structuredClone(constraints) },
            is_output: null,
          },
        );
      } else if (node.type === 'text') {
        if (typeof node.value !== 'string')
          throw new Error('Text literal must be a string');
        id = add('text', { TEXT: node.value }, { is_shadow: true });
      } else if (node.type === 'join') {
        if (!Array.isArray(node.items) || node.items.length < 2)
          throw new Error('Join requires at least two items');
        id = add(
          'text_join',
          {},
          {
            mutation: `<mutation items="${node.items.length}"/>`,
            shadows: Object.fromEntries(
              node.items.map((_, index) => [
                `ADD${index}`,
                `<shadow type="text" id="${randomUUID()}"><field name="TEXT"/></shadow>`,
              ]),
            ),
          },
        );
        node.items.forEach((value, index) =>
          expression(value, id, `ADD${index}`, scope),
        );
      } else if (node.type === 'cameraMotion') {
        if (
          !validCameraTarget(output, entity.kind, entity.id, node.target) ||
          !['motion', 'direction'].includes(node.action)
        )
          throw new Error('Invalid camera motion target or action');
        id = add('get_camera_data', {
          target: node.target,
          action_type: node.action,
        });
      } else if (Object.hasOwn(FACE_PREDICATES, node.type)) {
        const spec = FACE_PREDICATES[node.type];
        if (!spec.values.includes(node.value))
          throw new Error(`Invalid ${node.type} option ${node.value}`);
        id = add(spec.block, { [spec.field]: node.value });
      } else if (['faceAge', 'faceEmotion', 'faceShape'].includes(node.type)) {
        id = add(
          {
            faceAge: 'get_face_age',
            faceEmotion: 'get_emotion_result',
            faceShape: 'get_face_shape_result',
          }[node.type],
        );
      } else if (node.type === 'mousePosition') {
        if (!['x', 'y'].includes(node.axis))
          throw new Error(`Unsupported mouse axis ${node.axis}`);
        id = add('get_mouse_info', { position: node.axis });
      } else if (node.type === 'variable') {
        const variableId = resolveVariable(node);
        if (!variableId || output.variables[variableId].type === 'list')
          throw new Error(`Unknown scalar variable ${node.name}`);
        id = add('variables_get', { VAR: variableId });
      } else if (node.type === 'list') {
        const variableId = resolveVariable(node);
        if (!variableId || output.variables[variableId].type !== 'list')
          throw new Error(`Unknown list ${node.name}`);
        id = add('lists_get', { VAR: variableId }, { is_shadow: true });
      } else if (node.type === 'listValue') {
        if (!['first', 'last'].includes(node.mode))
          throw new Error(`Unsupported list selection ${node.mode}`);
        const variableId = resolveVariable(node);
        if (!variableId || output.variables[variableId].type !== 'list')
          throw new Error(`Unknown list ${node.name}`);
        id = add(
          'lists_get_value',
          { TYPE: node.mode },
          {
            shadows: {
              VAR: `<shadow type="lists_get" id="${randomUUID()}" inline="true" visible="visible"><field name="VAR">${variableId}</field></shadow>`,
              ...(node.mode === 'first'
                ? {
                    INDEX: `<shadow type="math_number" id="${randomUUID()}" visible="visible"><field constraints="1,Infinity,1," name="NUM">1</field></shadow>`,
                  }
                : {}),
            },
          },
        );
        expression(
          { type: 'list', name: node.name, variableId: node.variableId },
          id,
          'VAR',
          scope,
        );
        if (node.mode === 'first') expression(node.index, id, 'INDEX', scope);
      } else if (
        node.type === 'binary' &&
        (Object.hasOwn(ARITHMETIC, node.operator) ||
          Object.values(ARITHMETIC).includes(node.operator))
      ) {
        const operator = Object.hasOwn(ARITHMETIC, node.operator)
          ? node.operator
          : Object.keys(ARITHMETIC).find(
              (key) => ARITHMETIC[key] === node.operator,
            );
        id = add(
          'math_arithmetic',
          { OP: operator },
          { shadows: { A: numberShadow(), B: numberShadow() } },
        );
        workspace.blocks[id].is_output = null;
        expression(node.left, id, 'A', scope);
        expression(node.right, id, 'B', scope);
      } else if (node.type === 'compare') {
        if (!['EQ', 'NEQ', 'LT', 'LTE', 'GT', 'GTE'].includes(node.operator))
          throw new Error(`Unsupported comparison operator ${node.operator}`);
        id = add(
          'logic_compare',
          { OP: node.operator },
          { shadows: { A: numberShadow('text'), B: numberShadow('text') } },
        );
        expression(node.left, id, 'A', scope);
        expression(node.right, id, 'B', scope);
      } else if (node.type === 'trig') {
        if (
          !['SIN', 'COS', 'TAN', 'ASIN', 'ACOS', 'ATAN'].includes(node.operator)
        )
          throw new Error(
            `Unsupported trigonometric operator ${node.operator}`,
          );
        id = add(
          'math_trig',
          { OP: node.operator },
          { shadows: { NUM: numberShadow() } },
        );
        expression(node.value, id, 'NUM', scope);
      } else if (node.type === 'keyPressed') {
        if (
          !['down', 'up'].includes(node.event) ||
          typeof node.key !== 'string' ||
          (!/^\d+$/.test(node.key) && node.key !== 'any')
        )
          throw new Error(
            'Only numeric key codes or any with event down or up are supported',
          );
        id = add('check_key', { key_event_type: node.event, key: node.key });
      } else if (node.type === 'cloudVariable') {
        if (!['private', 'public'].includes(cloudVariables[node.id]?.type))
          throw new Error(`Unknown scalar cloud variable ${node.id}`);
        id = add('cloud_variables_get', { VAR: node.id });
      } else if (node.type === 'cloudListLength') {
        if (cloudVariables[node.id]?.type !== 'public_list')
          throw new Error(`Unknown cloud list ${node.id}`);
        id = add('cloud_lists_length', { VAR: node.id });
      } else if (node.type === 'collision') {
        if (
          !validCollisionTarget(output, entity, node.first, true) ||
          !validCollisionTarget(output, entity, node.second, false)
        )
          throw new Error('Invalid collision target');
        id = add('bump', { sprite1: node.first, sprite2: node.second });
      } else if (node.type === 'touchingColor') {
        if (
          !validCollisionTarget(output, entity, node.target, true) ||
          typeof node.color !== 'string' ||
          !/^#[0-9a-f]{6}$/i.test(node.color)
        )
          throw new Error('Invalid color collision target');
        id = add('bump_into_color', { sprite: node.target, color: node.color });
      } else if (node.type === 'touchingMouse') {
        id = add('bump', { sprite1: '__self', sprite2: '__mouse' });
      } else if (node.type === 'username') {
        id = add('username_get');
      } else if (node.type === 'answer') {
        id = add('get_answer');
      } else if (node.type === 'connectedUsers') {
        id = add('connected_users_get');
      } else if (node.type === 'time') {
        if (
          ![
            'year',
            'month',
            'date',
            'week',
            'week_num',
            'hour',
            'minute',
            'second',
          ].includes(node.part)
        )
          throw new Error(`Unsupported time part ${node.part}`);
        id = add('get_time', { op: node.part });
      } else if (node.type === 'mouse') {
        if (!['click', 'down', 'up'].includes(node.event))
          throw new Error(`Unsupported mouse event ${node.event}`);
        id = add('mouse_down', { mouse_event_type: node.event });
      } else if (node.type === 'logical') {
        if (!['AND', 'OR'].includes(node.operator))
          throw new Error(`Unsupported logical operator ${node.operator}`);
        id = add(
          'logic_operation',
          { OP: node.operator },
          {
            shadows: {
              A: '<empty type="logic_empty"><field name="BOOL"/></empty>',
              B: '<empty type="logic_empty"><field name="BOOL"/></empty>',
            },
          },
        );
        expression(node.left, id, 'A', scope);
        expression(node.right, id, 'B', scope);
      } else if (node.type === 'actorAttribute') {
        if (!validActorAttribute(output, entity, node.target, node.attribute))
          throw new Error('Invalid actor attribute');
        id = add('get_3', { sprite: node.target, attribute: node.attribute });
      } else if (node.type === 'attribute') {
        if (!['0', '1', '2'].includes(node.attribute))
          throw new Error(`Unsupported self attribute ${node.attribute}`);
        id = add('get_3', { sprite: '__self', attribute: node.attribute });
      } else if (node.type === 'random') {
        id = add(
          'random',
          {},
          {
            shadows: Object.fromEntries(
              ['a', 'b'].map((name) => [
                name,
                `<shadow xmlns="" id="${randomUUID()}" type="math_number"><field name="NUM">10</field></shadow>`,
              ]),
            ),
          },
        );
        expression(node.from, id, 'a', scope);
        expression(node.to, id, 'b', scope);
      } else if (node.type === 'modulo') {
        id = add(
          'math_modulo',
          {},
          {
            shadows: Object.fromEntries(
              ['DIVIDEND', 'DIVISOR'].map((name) => [
                name,
                `<shadow type="math_number" id="${randomUUID()}"><field constraints="-Infinity,Infinity,0," name="NUM">0</field></shadow>`,
              ]),
            ),
          },
        );
        expression(node.left, id, 'DIVIDEND', scope);
        expression(node.right, id, 'DIVISOR', scope);
      } else if (node.type === 'listLength') {
        const variableId = resolveVariable(node);
        if (output.variables[variableId].type !== 'list')
          throw new Error(`Unknown list ${node.name}`);
        id = add(
          'lists_length',
          {},
          {
            shadows: {
              VAR: `<shadow type="lists_get" id="${randomUUID()}" inline="true" visible="visible"><field name="VAR">${variableId}</field></shadow>`,
            },
          },
        );
        expression(
          { type: 'list', name: node.name, variableId: node.variableId },
          id,
          'VAR',
          scope,
        );
      } else if (node.type === 'costume') {
        if (typeof node.styleId !== 'string' || !node.styleId.trim())
          throw new Error('Costume expression requires styleId');
        id = add(
          'get_current_costume',
          { style_id: node.styleId },
          { is_shadow: true },
        );
      } else if (node.type === 'scene') {
        if (!output.theatre.scenes?.[node.id])
          throw new Error(`Unknown scene ${node.id}`);
        id = add('get_current_scene', { scene: node.id }, { is_shadow: true });
      } else if (node.type === 'parameter') {
        if (!scope.has(node.name))
          throw new Error(`Unknown function parameter ${node.name}`);
        id = add('procedures_2_parameter', { param_name: node.name });
      } else {
        id = runHook('compileExpression', node, {
          add,
          expression,
          chainInto,
          scope,
          project: output,
          entity,
          numberShadow,
          randomUUID,
          escapeXml,
          resolveVariable,
          signatures,
          registerMessage,
        });
        if (id === undefined)
          throw new Error(`Unsupported expression type ${node.type}`);
      }
      workspace.blocks[id].parent_id = parent;
      workspace.connections[parent][id] = {
        type: 'input',
        input_type: 'value',
        input_name: input,
      };
      const shadow = workspace.blocks[parent].shadows[input];
      const child = workspace.blocks[id];
      const shadowType =
        child.type === 'controller_shadow' ? 'math_number' : child.type;
      if (
        child.is_shadow &&
        shadow &&
        shadow.includes(`type="${shadowType}"`)
      ) {
        let xml = shadow.replace(/\bid="[^"]*"/, `id="${id}"`);
        for (const [field, value] of Object.entries(child.fields)) {
          const named = new RegExp(
            `(<field\\b[^>]*\\bname="${field}"[^>]*)(?:\\s*\\/>|>([^<]*)<\\/field>)`,
          );
          xml = xml.replace(
            named,
            (_, start) =>
              start.replace(/\s*\/$/, '') +
              '>' +
              escapeXml(String(value)) +
              '</field>',
          );
        }
        workspace.blocks[parent].shadows[input] = xml;
      }
      return id;
    };
    const chain = (
      nodes,
      parent,
      connection,
      scope = new Set(),
      inWarp = false,
    ) => {
      let previous = null;
      for (const [nodeIndex, node] of nodes.entries()) {
        const forbiddenInWarp = [
          'captureFace',
          'cameraOn',
          'cameraOff',
          ...extensions.flatMap((e) => e.forbiddenInWarp || []),
        ];
        const terminalTypes = extensions.flatMap((e) => e.terminalTypes || []);
        if (inWarp && forbiddenInWarp.includes(node.type))
          throw new Error(`${node.type} cannot be used inside warp`);
        if (terminalTypes.includes(node.type) && nodeIndex !== nodes.length - 1)
          throw new Error(`${node.type} must be the final statement`);
        let id;
        if (node.type === 'returnValue') {
          if (!scope.canReturn || nodeIndex !== nodes.length - 1 || !node.value) throw new Error('Return value must terminate a native return function branch');
          id = add('procedures_2_return_value', {}, {shadows:{VALUE:numberShadow('text')}});
          expression(node.value, id, 'VALUE', scope);
        } else if (node.type === 'set') {
          const varId = resolveVariable(node);
          if (!varId || output.variables[varId].type === 'list')
            throw new Error(`Unknown scalar variable ${node.name}`);
          id = add(
            'variables_set',
            { VAR: varId },
            { shadows: { VALUE: numberShadow('text') } },
          );
          workspace.blocks[id].is_output = null;
          expression(node.value, id, 'VALUE', scope);
        } else if (node.type === 'change') {
          const varId = resolveVariable(node);
          if (!varId || output.variables[varId].type === 'list')
            throw new Error(`Unknown scalar variable ${node.name}`);
          id = add(
            'change_variable',
            { valname: varId, method: 'increase' },
            { shadows: { n: numberShadow() } },
          );
          workspace.blocks[id].is_output = null;
          expression(node.value, id, 'n', scope);
        } else if (node.type === 'repeat') {
          id = add(
            'repeat_n_times',
            {},
            { shadows: { times: numberShadow(), DO: '' } },
          );
          expression(node.times, id, 'times', scope);
          chainInto(
            node.body,
            id,
            { type: 'input', input_type: 'statement', input_name: 'DO' },
            scope,
            inWarp,
          );
        } else if (node.type === 'forever') {
          id = add('repeat_forever', {}, { shadows: { DO: '' } });
          chainInto(
            node.body,
            id,
            { type: 'input', input_type: 'statement', input_name: 'DO' },
            scope,
            inWarp,
          );
        } else if (node.type === 'if') {
          if (node.elseIf) throw new Error('elseif is not supported');
          id = add(
            'controls_if',
            {},
            {
              mutation: node.else ? '<mutation else="1"/>' : '',
              shadows: {
                IF0: '<empty type="logic_empty"/>',
                DO0: '',
                ...(node.else ? { ELSE: '' } : {}),
              },
            },
          );
          expression(node.test, id, 'IF0', scope);
          chainInto(
            node.then,
            id,
            { type: 'input', input_type: 'statement', input_name: 'DO0' },
            scope,
            inWarp,
          );
          if (node.else)
            chainInto(
              node.else,
              id,
              { type: 'input', input_type: 'statement', input_name: 'ELSE' },
              scope,
              inWarp,
            );
        } else if (node.type === 'warp') {
          id = add('warp', {}, { shadows: { DO: '' } });
          chainInto(
            node.body,
            id,
            { type: 'input', input_type: 'statement', input_name: 'DO' },
            scope,
            true,
          );
        } else if (node.type === 'wait') {
          id = add(
            'wait',
            {},
            {
              shadows: {
                time: `<shadow type="math_number" id="${randomUUID()}"><field name="NUM">1</field></shadow>`,
              },
            },
          );
          expression(node.time, id, 'time', scope);
        } else if (node.type === 'pointTowards') {
          id = add(
            'self_point_towards',
            {},
            {
              shadows: {
                degrees: `<shadow type="math_number" id="${randomUUID()}"><field name="NUM">45</field></shadow>`,
              },
            },
          );
          expression(node.degrees, id, 'degrees', scope);
        } else if (node.type === 'goForward') {
          id = add(
            'self_go_forward',
            {},
            {
              shadows: {
                steps: `<shadow xmlns="" id="${randomUUID()}" type="math_number"><field name="NUM">10</field></shadow>`,
              },
            },
          );
          expression(node.steps, id, 'steps', scope);
        } else if (node.type === 'rotate') {
          id = add(
            'self_rotate',
            {},
            {
              shadows: {
                degrees: `<shadow xmlns="" id="${randomUUID()}" type="math_number"><field name="NUM">10</field></shadow>`,
              },
            },
          );
          expression(node.degrees, id, 'degrees', scope);
        } else if (node.type === 'setScale') {
          id = add(
            'set_scale',
            {},
            {
              shadows: {
                scale: `<shadow type="math_number" id="${randomUUID()}"><field constraints="0,Infinity,0," name="NUM">120</field></shadow>`,
              },
            },
          );
          expression(node.scale, id, 'scale', scope);
        } else if (node.type === 'setCostume') {
          id = add(
            'set_costume',
            {},
            {
              shadows: {
                index: `<shadow type="get_current_costume" id="${randomUUID()}" inline="true" visible="visible"><field name="style_id">?</field></shadow>`,
              },
            },
          );
          expression(node.index, id, 'index', scope);
        } else if (node.type === 'theatreLayer') {
          if (
            !['peak', 'bottom', 'previous_level', 'next_level'].includes(
              node.layer,
            )
          )
            throw new Error(`Unsupported theatre layer ${node.layer}`);
          id = add('set_theatre_layer', { layer: node.layer });
        } else if (node.type === 'switchScreen') {
          if (!output.theatre.scenes?.[node.sceneId])
            throw new Error(`Unknown scene ${node.sceneId}`);
          id = add(
            'switch_to_screen',
            {},
            {
              shadows: {
                screen: `<shadow type="get_current_scene" id="${randomUUID()}" inline="true" visible="visible"><field name="scene">${node.sceneId}</field></shadow>`,
              },
            },
          );
          expression({ type: 'scene', id: node.sceneId }, id, 'screen', scope);
        } else if (node.type === 'setEffect') {
          if (!['0', '1', '2', '3', '4', '5', '6', '7'].includes(node.scope))
            throw new Error(`Unsupported effect scope ${node.scope}`);
          const max =
            node.scope === '0'
              ? 360
              : node.scope === '2'
                ? 200
                : ['3', '7'].includes(node.scope)
                  ? null
                  : 100;
          const constraints = {
            min: 0,
            max,
            precision: 0,
            mod: node.scope === '0' ? 'false' : null,
          };
          id = add(
            'self_set_effect_2',
            { scope: node.scope },
            {
              shadows: {
                val: `<shadow type="math_number" id="${randomUUID()}"><field constraints="0,${max ?? 'Infinity'},0,${constraints.mod ?? ''}" name="NUM">0</field></shadow>`,
              },
            },
          );
          expression(
            node.value?.type === 'number'
              ? {
                  type: 'controllerNumber',
                  value: node.value.value,
                  constraints,
                }
              : node.value,
            id,
            'val',
            scope,
          );
        } else if (
          node.type === 'showCloudList' ||
          node.type === 'hideCloudList'
        ) {
          if (
            !cloudVariables[node.id] ||
            cloudVariables[node.id].type !== 'public_list'
          )
            throw new Error(`Unknown cloud list ${node.id}`);
          id = add('show_hide_cloud_list', {
            FUNC: node.type === 'showCloudList' ? 'show' : 'hide',
            VAR: node.id,
          });
        } else if (node.type === 'appendCloudList') {
          if (cloudVariables[node.id]?.type !== 'public_list')
            throw new Error(`Unknown cloud list ${node.id}`);
          if (node.position !== undefined && node.position !== 'first')
            throw new Error('Invalid cloud append position');
          id = add(
            'cloud_lists_append',
            { VAR: node.id, POS: node.position || 'last' },
            {
              shadows: {
                VALUE: `<shadow xmlns="" type="math_number" id="${randomUUID()}"><field constraints="-Infinity,Infinity,0," allow_text="true" name="NUM">0</field></shadow>`,
              },
            },
          );
          expression(node.value, id, 'VALUE', scope);
        } else if (node.type === 'deleteCloudList') {
          if (cloudVariables[node.id]?.type !== 'public_list')
            throw new Error(`Unknown cloud list ${node.id}`);
          if (node.mode !== undefined && !['last', 'all'].includes(node.mode))
            throw new Error('Invalid cloud list deletion mode');
          id = add(
            'cloud_lists_delete',
            { VAR: node.id, TYPE: node.mode || 'nth' },
            {
              shadows: node.mode
                ? {}
                : {
                    INDEX: `<shadow type="math_number" id="${randomUUID()}"><field constraints="-Infinity,Infinity,0," name="NUM">1</field></shadow>`,
                  },
            },
          );
          if (!node.mode) expression(node.index, id, 'INDEX', scope);
        } else if (node.type === 'deleteList') {
          if (!['all', 'first', 'last'].includes(node.mode))
            throw new Error(`Unsupported list deletion ${node.mode}`);
          const variableId = resolveVariable(node);
          if (output.variables[variableId].type !== 'list')
            throw new Error(`Unknown list ${node.name}`);
          id = add(
            'lists_delete',
            { TYPE: node.mode },
            {
              shadows: {
                VAR: `<shadow type="lists_get" id="${randomUUID()}" inline="true" visible="visible"><field name="VAR">${escapeXml(variableId)}</field></shadow>`,
                ...(node.mode === 'first'
                  ? {
                      INDEX: `<shadow type="math_number" id="${randomUUID()}" visible="visible"><field constraints="1,Infinity,1," name="NUM">1</field></shadow>`,
                    }
                  : {}),
              },
            },
          );
          expression(
            { type: 'list', name: node.name, variableId: node.variableId },
            id,
            'VAR',
            scope,
          );
          if (node.mode === 'first') expression(node.index, id, 'INDEX', scope);
        } else if (node.type === 'appendList') {
          const variableId = resolveVariable(node);
          if (output.variables[variableId].type !== 'list')
            throw new Error(`Unknown list ${node.name}`);
          id = add(
            'lists_append',
            {},
            {
              shadows: {
                VAR: `<shadow type="lists_get" id="${randomUUID()}" inline="true" visible="visible"><field name="VAR">${escapeXml(variableId)}</field></shadow>`,
                VALUE: `<shadow type="math_number" id="${randomUUID()}" visible="visible"><field constraints="-Infinity,Infinity,0," allow_text="true" name="NUM">0</field></shadow>`,
              },
            },
          );
          expression(
            { type: 'list', name: node.name, variableId: node.variableId },
            id,
            'VAR',
            scope,
          );
          expression(node.value, id, 'VALUE', scope);
        } else if (node.type === 'insertList') {
          const variableId = resolveVariable(node);
          if (output.variables[variableId].type !== 'list')
            throw new Error(`Unknown list ${node.name}`);
          id = add(
            'lists_insert_value',
            {},
            {
              shadows: {
                VAR: `<shadow type="lists_get" id="${randomUUID()}" inline="true" visible="visible"><field name="VAR">${escapeXml(variableId)}</field></shadow>`,
                VALUE: `<shadow xmlns="" id="${randomUUID()}" type="math_number"><field name="NUM"/></shadow>`,
                INDEX: `<shadow type="math_number" id="${randomUUID()}" visible="visible"><field constraints="-Infinity,Infinity,0," name="NUM">1</field></shadow>`,
              },
            },
          );
          expression(
            { type: 'list', name: node.name, variableId: node.variableId },
            id,
            'VAR',
            scope,
          );
          expression(node.value, id, 'VALUE', scope);
          expression(node.index, id, 'INDEX', scope);
        } else if (node.type === 'setCloudVariable') {
          if (!['private', 'public'].includes(cloudVariables[node.id]?.type))
            throw new Error(`Unknown scalar cloud variable ${node.id}`);
          id = add(
            'cloud_variables_set',
            { VAR: node.id },
            {
              shadows: {
                VALUE: `<shadow xmlns="" type="math_number" id="${randomUUID()}"><field constraints="-Infinity,Infinity,0," allow_text="true" name="NUM">0</field></shadow>`,
              },
            },
          );
          expression(node.value, id, 'VALUE', scope);
        } else if (node.type === 'mirror') {
          const scene =
            entity.kind === 'scenes'
              ? entity.id
              : output.theatre.actors[entity.id]?.scene;
          if (
            !(node.actorId === '__self' && entity.kind === 'actors') &&
            (!output.theatre.actors?.[node.actorId] ||
              output.theatre.actors[node.actorId].scene !== scene)
          )
            throw new Error(
              `Unknown actor or actor in another scene: ${node.actorId}`,
            );
          id = add('mirror', { sprite: node.actorId });
        } else if (node.type === 'stop') {
          if (!['0', '1', '2', '3'].includes(node.scope))
            throw new Error(`Unsupported stop scope ${node.scope}`);
          if (['0', '1'].includes(node.scope) && nodeIndex !== nodes.length - 1)
            throw new Error('Stop must be the final statement');
          id = add('stop', { scope: node.scope });
        } else if (node.type === 'sceneTransition') {
          if (node.transition !== 'fadeInOut')
            throw new Error(`Unsupported scene transition ${node.transition}`);
          id = add('set_scene_transition', { transition: node.transition });
        } else if (
          node.type === 'nextCostume' ||
          node.type === 'previousCostume'
        ) {
          id = add('self_prev_next_style', {
            prev_or_next: node.type === 'nextCostume' ? 'next' : 'prev',
          });
        } else if (node.type === 'changeCoordinate') {
          if (!['x', 'y'].includes(node.axis))
            throw new Error(`Unsupported coordinate ${node.axis}`);
          if (
            node.direction !== undefined &&
            !['increase', 'decrease'].includes(node.direction)
          )
            throw new Error('Unsupported coordinate direction');
          id = add(
            'self_change_coordinate',
            { increase: node.direction || 'increase', coordinary: node.axis },
            {
              shadows: {
                value: `<shadow type="math_number" id="${randomUUID()}"><field constraints="-Infinity,Infinity,0," name="NUM">0</field></shadow>`,
              },
            },
          );
          expression(node.value, id, 'value', scope);
        } else if (node.type === 'call') {
          id = add(
            'procedures_2_callnoreturn',
            { NAME: node.name },
            {
              mutation: `<mutation name="${escapeXml(node.name)}">${(node.parameters || []).map((name) => `<procedures_2_parameter_shadow name="${escapeXml(name)}"/>`).join('')}</mutation>`,
              shadows: Object.fromEntries(
                (node.parameters || []).map((_, index) => [
                  `ARG${index}`,
                  numberShadow('text'),
                ]),
              ),
            },
          );
          for (let index = 0; index < (node.args || []).length; index++)
            expression(node.args[index], id, `ARG${index}`, scope);
        } else if (node.type === 'penUp' || node.type === 'penDown') {
          id = add(node.type === 'penUp' ? 'self_pen_up' : 'self_pen_down');
        } else if (node.type === 'clearDrawing') {
          id = add('clear_drawing');
        } else if (node.type === 'hideRanking') {
          id = add('hide_ranking');
        } else if (node.type === 'showRanking') {
          if (cloudVariables[node.id]?.type !== 'private')
            throw new Error(`Unknown private cloud variable ${node.id}`);
          id = add('show_ranking', { VAR: node.id });
        } else if (node.type === 'tell') {
          const scene =
            entity.kind === 'scenes'
              ? entity.id
              : output.theatre.actors[entity.id]?.scene;
          if (
            node.actorId === entity.id ||
            !output.theatre.actors?.[node.actorId] ||
            output.theatre.actors[node.actorId].scene !== scene
          )
            throw new Error(
              `Unknown or out-of-scene tell actor ${node.actorId}`,
            );
          id = add('tell', { sprite: node.actorId }, { shadows: { DO: '' } });
          chainInto(
            node.body,
            id,
            { type: 'input', input_type: 'statement', input_name: 'DO' },
            scope,
            inWarp,
          );
        } else if (node.type === 'broadcastAndWait') {
          if (typeof node.message !== 'string' && !node.messageValue)
            throw new Error('Broadcast requires a message');
          if (typeof node.message === 'string') {
            registerMessage(node.message);
            id = add('self_broadcast_and_wait');
            const child = add(
              'broadcast_input',
              { MESSAGE: node.message },
              { is_shadow: true },
            );
            workspace.blocks[id].shadows.message =
              `<shadow type="broadcast_input" id="${child}" visible="visible"><field name="MESSAGE">${escapeXml(node.message)}</field></shadow>`;
            workspace.blocks[child].parent_id = id;
            workspace.connections[id][child] = {
              type: 'input',
              input_type: 'value',
              input_name: 'message',
            };
          } else {
            id = add(
              'self_broadcast_and_wait',
              {},
              {
                shadows: {
                  message: `<shadow type="text" id="${randomUUID()}"><field name="TEXT"/></shadow>`,
                },
              },
            );
            expression(node.messageValue, id, 'message', scope);
          }
        } else if (node.type === 'setPenColor') {
          if (
            typeof node.color !== 'string' ||
            !/^#[0-9a-f]{6}$/i.test(node.color)
          )
            throw new Error('Pen color must be a six-digit hex color');
          id = add('self_set_pen_color', { color: node.color });
        } else if (node.type === 'setFillColor') {
          if (
            typeof node.color !== 'string' ||
            !/^#[0-9a-f]{6}$/i.test(node.color)
          )
            throw new Error('Fill color must be a six-digit hex color');
          id = add('set_fill_style', { color: node.color });
        } else if (node.type === 'cameraOn' || node.type === 'cameraOff') {
          id = add('set_camera_status', {
            status: node.type === 'cameraOn' ? 'true' : 'false',
          });
        } else if (node.type === 'cameraOpacity') {
          id = add(
            'set_camera_opcity',
            {},
            { shadows: { opcity: numberShadow() } },
          );
          expression(node.value, id, 'opcity', scope);
        } else if (node.type === 'captureFace') {
          id = add('capture_or_upload_face_pic');
        } else if (node.type === 'ask') {
          id = add(
            'self_ask',
            {},
            {
              shadows: {
                text: `<shadow type="text" id="${randomUUID()}"><field name="TEXT"/></shadow>`,
              },
            },
          );
          expression(node.text, id, 'text', scope);
        } else if (node.type === 'setPenSize') {
          id = add(
            'self_set_pen_size',
            {},
            {
              shadows: {
                size: `<shadow xmlns="" id="${randomUUID()}" type="math_number"><field name="NUM">2</field></shadow>`,
              },
            },
          );
          expression(node.size, id, 'size', scope);
        } else if (node.type === 'moveTo') {
          if (!node.x || !node.y)
            throw new Error('moveTo requires x and y expressions');
          id = add(
            'self_move_to',
            {},
            {
              shadows: {
                x: `<shadow type="math_number" id="${randomUUID()}"><field constraints="-Infinity,Infinity,0," name="NUM">0</field></shadow>`,
                y: `<shadow type="math_number" id="${randomUUID()}"><field constraints="-Infinity,Infinity,0," name="NUM">0</field></shadow>`,
              },
            },
          );
          expression(node.x, id, 'x', scope);
          expression(node.y, id, 'y', scope);
        } else if (node.type === 'appear' || node.type === 'disappear') {
          id = add(node.type === 'appear' ? 'self_appear' : 'self_disappear');
        } else if (
          node.type === 'showVariable' ||
          node.type === 'hideVariable'
        ) {
          const varId = resolveVariable(node);
          id = add('show_hide_variable', {
            FUNC: node.type === 'showVariable' ? 'show' : 'hide',
            VAR: varId,
          });
        } else {
          id = runHook('compileStatement', node, {
            add,
            expression,
            chainInto: (body, parent, connection, bodyScope) =>
              chainInto(body, parent, connection, bodyScope, inWarp),
            scope,
            project: output,
            entity,
            numberShadow,
            randomUUID,
            escapeXml,
            resolveVariable,
            signatures,
            registerMessage,
          });
          if (id === undefined)
            throw new Error(`Unsupported statement type ${node.type}`);
        }
        const block = workspace.blocks[id];
        block.parent_id = previous || parent;
        if (previous) workspace.connections[previous][id] = { type: 'next' };
        else workspace.connections[parent][id] = connection;
        previous = id;
      }
    };
    function chainInto(
      nodes,
      parent,
      connection,
      scope = new Set(),
      inWarp = false,
    ) {
      chain(nodes || [], parent, connection, scope, inWarp);
    }
    const signatures = new Map();
    const nativeReturnFunctions = new Set();
    for (const loose of entity.looseParameters || []) {
      const block = loose.block;
      if (
        !block ||
        block.type !== 'procedures_2_parameter' ||
        typeof block.id !== 'string' ||
        !block.id ||
        block.parent_id !== null ||
        Object.keys(block.fields || {}).length !== 1 ||
        typeof block.fields.param_name !== 'string' ||
        !block.fields.param_name ||
        !Array.isArray(block.location) ||
        block.location.length !== 2 ||
        block.location.some(
          (value) => typeof value !== 'number' || !Number.isFinite(value),
        ) ||
        (block.mutation || '') !== '' ||
        Object.keys(block.shadows || {}).length ||
        block.is_output !== null ||
        workspace.blocks[block.id]
      )
        throw new Error('Invalid loose parameter block');
      workspace.blocks[block.id] = structuredClone(block);
      workspace.connections[block.id] = {};
    }
    for (const fn of entity.functions || []) {
      if (
        typeof fn.name !== 'string' ||
        !fn.name.trim() ||
        !Array.isArray(fn.parameters) ||
        fn.parameters.some(
          (name) => typeof name !== 'string' || !name.trim(),
        ) ||
        new Set(fn.parameters).size !== fn.parameters.length
      )
        throw new Error('Function requires a name and unique parameter names');
      if (signatures.has(fn.name))
        throw new Error(`Duplicate function ${fn.name}`);
      signatures.set(fn.name, fn.parameters);
      if (fn.returnsValue === true) nativeReturnFunctions.add(fn.name);
    }
    for (const fn of entity.functions || []) {
      const parameterShadows = Object.fromEntries(
        fn.parameters.map((_, index) => [
          `PARAMS${index}`,
          `<shadow type="math_number" id="${randomUUID()}"><field name="NUM"/></shadow>`,
        ]),
      );
      const id = add(
        'procedures_2_defnoreturn',
        { NAME: fn.name },
        {
          mutation: `<mutation>${fn.parameters.map((name) => `<arg name="${escapeXml(name)}"/>`).join('')}</mutation>`,
          shadows: { STACK: '', ...parameterShadows },
        },
      );
      for (let index = 0; index < fn.parameters.length; index++) {
        const parameter = add('procedures_2_stable_parameter', {
          param_name: fn.parameters[index],
        });
        workspace.blocks[parameter].parent_id = id;
        workspace.connections[id][parameter] = {
          type: 'input',
          input_type: 'value',
          input_name: `PARAMS${index}`,
        };
      }
      chainInto(
        fn.body,
        id,
        { type: 'input', input_type: 'statement', input_name: 'STACK' },
        Object.assign(new Set(fn.parameters), {canReturn:fn.returnsValue === true}),
      );
    }
    for (const script of entity.scripts) {
      let eventId, extendedConnection;
      if (script.event === 'start') eventId = add('start_on_click');
      else if (script.event === 'spriteClick')
        eventId = add(
          'sprite_on_tap',
          { actor: '__self', type: 'mouse_click' },
          { shadows: { DO: '' } },
        );
      else if (script.event === 'mirrorStart')
        eventId = add('start_as_a_mirror', {}, { shadows: { DO: '' } });
      else if (script.event === 'message') {
        if (typeof script.message !== 'string' && !script.messageValue)
          throw new Error('Message event requires a message');
        if (typeof script.message !== 'string') {
          eventId = add(
            'self_listen',
            {},
            {
              shadows: {
                message: `<shadow type="text" id="${randomUUID()}"><field name="TEXT"/></shadow>`,
                DO: '',
              },
            },
          );
          expression(script.messageValue, eventId, 'message');
        } else {
          registerMessage(script.message);
          const messageId = randomUUID();
          eventId = add(
            'self_listen',
            {},
            {
              shadows: {
                message: `<shadow type="broadcast_input" id="${messageId}" visible="visible"><field name="MESSAGE">${escapeXml(script.message)}</field></shadow>`,
                DO: '',
              },
            },
          );
          const child = add(
            'broadcast_input',
            { MESSAGE: script.message },
            { is_shadow: true },
          );
          // add() owns generated IDs; ensure the shadow's XML refers to the connected block.
          workspace.blocks[eventId].shadows.message = workspace.blocks[
            eventId
          ].shadows.message.replace(messageId, child);
          workspace.blocks[child].parent_id = eventId;
          workspace.connections[eventId][child] = {
            type: 'input',
            input_type: 'value',
            input_name: 'message',
          };
        }
      } else if (script.event === 'backdropChange') {
        if (
          typeof script.sceneId !== 'string' ||
          !output.theatre.scenes?.[script.sceneId]
        )
          throw new Error(`Unknown scene ${script.sceneId}`);
        eventId = add(
          'backdrop_on_change',
          { sprite: script.sceneId },
          { shadows: { DO: '' } },
        );
      } else {
        const extended = runHook('compileEvent', script, {
          add,
          expression,
          project: output,
          entity,
          numberShadow,
          randomUUID,
          escapeXml,
        });
        if (extended === undefined)
          throw new Error(`Unsupported event ${script.event}`);
        ({ id: eventId, connection: extendedConnection } = extended);
        if (
          !workspace.blocks[eventId] ||
          !extendedConnection ||
          !['input', 'next'].includes(extendedConnection.type)
        )
          throw new Error(`Invalid extension event ${script.event}`);
      }
      workspace.blocks[eventId].location = [
        40,
        40 + Object.keys(workspace.blocks).length * 24,
      ];
      if (extendedConnection)
        chainInto(script.body, eventId, extendedConnection);
      else if (
        ['backdropChange', 'spriteClick', 'mirrorStart', 'message'].includes(
          script.event,
        )
      )
        chainInto(script.body, eventId, {
          type: 'input',
          input_type: 'statement',
          input_name: 'DO',
        });
      else chain(script.body, eventId, { type: 'next' });
    }
    for (const block of Object.values(workspace.blocks)) {
      if (block.type !== 'procedures_2_callnoreturn') continue;
      const signature = signatures.get(block.fields.NAME);
      if (!signature) throw new Error(`Unknown function ${block.fields.NAME}`);
      const paramNames = [
        ...block.mutation.matchAll(
          /<procedures_2_parameter_shadow\s+name="([^"]+)"\s*\/>/g,
        ),
      ].map((match) => unescapeXml(match[1]));
      if (
        paramNames.length !== signature.length ||
        paramNames.some((name, index) => name !== signature[index])
      )
        throw new Error(`Call signature mismatch for ${block.fields.NAME}`);
      if (
        Object.keys(workspace.connections[block.id]).filter(
          (child) => workspace.connections[block.id][child].type === 'input',
        ).length !== signature.length
      )
        throw new Error(
          `Call argument count mismatch for ${block.fields.NAME}`,
        );
    }
    validateWorkspace(workspace, entityKey);
    output.theatre[entity.kind][entity.id].block_data_json = workspace;
  }
  for (const kind of ['actors', 'scenes']) {
    for (const [id, value] of Object.entries(output.theatre[kind] || {})) {
      const hasScripts =
        Object.keys(value.block_data_json?.blocks || {}).length > 0;
      if (!options.scoped && hasScripts && !entitiesSeen.has(`${kind}/${id}`))
        throw new Error(
          `Source must declare scripted template entity ${kind}/${id}`,
        );
    }
  }
  return output;
}

module.exports = { compileSource, ARITHMETIC };
