const { validCameraTarget } = require('../shared/camera-target');
const {
  validCollisionTarget,
  validActorAttribute,
} = require('../shared/sensing-targets');
const { runHook } = require('../blocks/block-extensions');
const { FACE_PREDICATES } = require('../shared/face-predicates');
const fs = require('node:fs');
const path = require('node:path');
const { validateWorkspace } = require('../project/workspace-project');
const { ARITHMETIC } = require('./arithmetic-operators');
const { createWorkspaceReader } = require('./source-decompiler-workspace');
const { collectSourceVariables } = require('./source-decompiler-variables');

function decompileEntity(project, kind, entityId) {
  if (!['actors', 'scenes'].includes(kind))
    throw new Error(`Unknown entity kind ${kind}`);
  const entity = project.theatre?.[kind]?.[entityId];
  if (!entity?.block_data_json)
    throw new Error(`Entity workspace not found: ${kind}/${entityId}`);
  const workspace = entity.block_data_json;
  const label = `${kind}/${entityId}`;
  validateWorkspace(workspace, label);
  const blocks = workspace.blocks;
  const { variables, variableById, sourceVariables } = collectSourceVariables(
    project,
    entityId,
    label,
  );
  const { failBlock, decodeMutationValue, children, visited, claim, input } =
    createWorkspaceReader(workspace, label);
  const variableName = (id, field) => {
    const varId = blocks[id].fields?.[field];
    const variable = variableById.get(varId);
    if (
      !variable ||
      (!variable.is_global && variable.current_entity !== entityId)
    )
      failBlock(id, `unknown or out-of-scope variable reference ${varId}`);
    return variable.name;
  };
  const variableRef = (id, field) => {
    const name = variableName(id, field);
    const variable = variableById.get(blocks[id].fields[field]);
    const ambiguous =
      variable.is_global &&
      Object.values(variables).filter((v) => v.is_global && v.name === name)
        .length > 1;
    return {
      name,
      ...(!variable.is_global || ambiguous
        ? { variableId: variable.id || blocks[id].fields[field] }
        : {}),
    };
  };
  const messageInput = (id, scope) => {
    const messageId = input(id, 'message', 'value');
    const message = blocks[messageId];
    if (message.type !== 'broadcast_input')
      return { messageValue: expression(messageId, scope) };
    if (
      !message.is_shadow ||
      Object.keys(message.fields || {}).length !== 1 ||
      typeof message.fields.MESSAGE !== 'string' ||
      children(messageId).length ||
      (message.mutation || '') !== '' ||
      Object.keys(message.shadows || {}).length ||
      message.is_output !== null
    )
      failBlock(
        messageId,
        'message shadow schema does not match the verified sample',
      );
    claim(messageId);
    return { message: message.fields.MESSAGE };
  };
  const expression = (id, scope = new Set()) => {
    const block = blocks[id];
    claim(id);
    if (block.type === 'math_number') {
      const value = Number(block.fields?.NUM);
      if (!Number.isFinite(value)) failBlock(id, 'invalid numeric literal');
      if (children(id).length)
        failBlock(id, 'numeric literal must not have inputs');
      return { type: 'number', value };
    }
    if (block.type === 'controller_shadow') {
      const value = Number(block.fields?.NUM);
      const constraints = block.field_constraints?.NUM || {};
      if (
        !block.is_shadow ||
        !Number.isFinite(value) ||
        children(id).length ||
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
        failBlock(id, 'invalid controller value or constraints');
      const standard = { min: 0, max: 200, precision: 0, mod: null };
      return {
        type: 'controllerNumber',
        value,
        ...(JSON.stringify(constraints) === JSON.stringify(standard)
          ? {}
          : { constraints: structuredClone(constraints) }),
      };
    }
    if (block.type === 'text') {
      if (
        !block.is_shadow ||
        Object.keys(block.fields || {}).length !== 1 ||
        typeof block.fields.TEXT !== 'string' ||
        (block.mutation || '') !== '' ||
        Object.keys(block.shadows || {}).length ||
        block.is_output !== null ||
        children(id).length
      )
        failBlock(id, 'text literal schema does not match the verified sample');
      return { type: 'text', value: block.fields.TEXT };
    }
    if (block.type === 'text_join') {
      const match = /^<mutation items="(\d+)"\s*\/>$/.exec(
        block.mutation || '',
      );
      const count = match ? Number(match[1]) : 0;
      if (
        count < 2 ||
        count > 1000 ||
        Object.keys(block.fields || {}).length ||
        block.is_output !== null ||
        children(id).length !== count ||
        Object.keys(block.shadows || {}).some(
          (name) => !/^ADD\d+$/.test(name) || Number(name.slice(3)) >= count,
        )
      )
        failBlock(id, 'text join schema does not match the verified sample');
      return {
        type: 'join',
        items: Array.from({ length: count }, (_, index) =>
          expression(input(id, `ADD${index}`, 'value'), scope),
        ),
      };
    }
    if (block.type === 'variables_get') {
      const name = variableName(id, 'VAR');
      if (variableById.get(block.fields?.VAR)?.type === 'list')
        failBlock(id, 'list variables must use lists_get');
      if (children(id).length)
        failBlock(id, 'variable read must not have inputs');
      return { type: 'variable', ...variableRef(id, 'VAR') };
    }
    if (block.type === 'lists_get') {
      const varId = block.fields?.VAR;
      const variable = variableById.get(varId);
      if (
        !variable ||
        (!variable.is_global && variable.current_entity !== entityId) ||
        variable.type !== 'list' ||
        !block.is_shadow ||
        children(id).length ||
        Object.keys(block.fields || {}).length !== 1 ||
        Object.keys(block.shadows || {}).length ||
        (block.mutation || '') !== '' ||
        block.is_output !== null
      )
        failBlock(id, 'invalid list reference');
      const ambiguous =
        Object.values(variables).filter(
          (v) => v.is_global && v.name === variable.name,
        ).length > 1;
      return {
        type: 'list',
        name: variable.name,
        ...(!variable.is_global || ambiguous ? { variableId: varId } : {}),
      };
    }
    if (block.type === 'lists_get_value') {
      const mode = block.fields?.TYPE,
        names = mode === 'first' ? ['VAR', 'INDEX'] : ['VAR'];
      if (
        !['first', 'last'].includes(mode) ||
        Object.keys(block.fields || {}).length !== 1 ||
        (block.mutation || '') !== '' ||
        block.is_output !== null
      )
        failBlock(id, 'unsupported list value schema');
      const inputs = children(id).filter((item) => item.type === 'input');
      if (
        inputs.length !== names.length ||
        inputs.some(
          (item) =>
            item.input_type !== 'value' || !names.includes(item.input_name),
        )
      )
        failBlock(id, 'list value inputs invalid');
      if (
        Object.keys(block.shadows || {}).some((name) => !names.includes(name))
      )
        failBlock(id, 'unexpected list value shadow input');
      if (
        Object.keys(block.shadows || {}).length !== names.length ||
        !/type="lists_get"/.test(block.shadows.VAR || '') ||
        (mode === 'first' &&
          !/type="math_number"/.test(block.shadows.INDEX || ''))
      )
        failBlock(
          id,
          'list value shadow defaults do not match the verified sample',
        );
      const varNode = expression(input(id, 'VAR', 'value'), scope);
      if (varNode.type !== 'list')
        failBlock(id, 'list value VAR must reference a list');
      return {
        type: 'listValue',
        name: varNode.name,
        ...(varNode.variableId ? { variableId: varNode.variableId } : {}),
        mode,
        ...(mode === 'first'
          ? { index: expression(input(id, 'INDEX', 'value'), scope) }
          : {}),
      };
    }
    if (block.type === 'procedures_2_parameter') {
      const name = block.fields?.param_name;
      if (!scope.has(name))
        failBlock(id, `parameter ${name} is outside its function scope`);
      return { type: 'parameter', name };
    }
    if (block.type === 'math_arithmetic') {
      const operator = block.fields?.OP;
      if (!Object.hasOwn(ARITHMETIC, operator))
        failBlock(id, `unsupported arithmetic operator ${operator}`);
      const extras = children(id).filter(
        (item) =>
          item.type !== 'input' || !['A', 'B'].includes(item.input_name),
      );
      if (extras.length)
        failBlock(
          id,
          `unexpected connection ${extras[0].input_name || extras[0].type}`,
        );
      return {
        type: 'binary',
        operator,
        left: expression(input(id, 'A', 'value'), scope),
        right: expression(input(id, 'B', 'value'), scope),
      };
    }
    if (block.type === 'logic_compare') {
      const operator = block.fields?.OP;
      if (!['EQ', 'NEQ', 'LT', 'LTE', 'GT', 'GTE'].includes(operator))
        failBlock(id, `unsupported comparison operator ${operator}`);
      return {
        type: 'compare',
        operator,
        left: expression(input(id, 'A', 'value'), scope),
        right: expression(input(id, 'B', 'value'), scope),
      };
    }
    if (block.type === 'math_trig') {
      const operator = block.fields?.OP;
      if (!['SIN', 'COS', 'TAN', 'ASIN', 'ACOS', 'ATAN'].includes(operator))
        failBlock(id, `unsupported trigonometric operator ${operator}`);
      if (
        Object.keys(block.fields || {}).length !== 1 ||
        (block.mutation || '') !== '' ||
        block.is_output !== null
      )
        failBlock(
          id,
          'trigonometric block schema does not match the verified sample',
        );
      const inputs = children(id).filter((item) => item.type === 'input');
      if (
        inputs.length !== 1 ||
        inputs[0].input_type !== 'value' ||
        inputs[0].input_name !== 'NUM'
      )
        failBlock(
          id,
          'trigonometric block requires exactly one NUM value input',
        );
      if (Object.keys(block.shadows || {}).some((name) => name !== 'NUM'))
        failBlock(id, 'unexpected trigonometric shadow input');
      return {
        type: 'trig',
        operator,
        value: expression(input(id, 'NUM', 'value'), scope),
      };
    }
    if (block.type === 'check_key') {
      const fields = block.fields || {};
      if (
        Object.keys(fields).length !== 2 ||
        !['down', 'up'].includes(fields.key_event_type) ||
        typeof fields.key !== 'string' ||
        (!/^\d+$/.test(fields.key) && fields.key !== 'any') ||
        (block.mutation || '') !== '' ||
        Object.keys(block.shadows || {}).length ||
        block.is_output !== null ||
        children(id).length
      )
        failBlock(id, 'key check schema does not match the verified sample');
      return {
        type: 'keyPressed',
        event: fields.key_event_type,
        key: fields.key,
      };
    }
    if (block.type === 'cloud_variables_get') {
      const cloud = project.cloud_variables?.[block.fields?.VAR];
      if (
        !cloud ||
        !['private', 'public'].includes(cloud.type) ||
        (block.mutation || '') !== '' ||
        Object.keys(block.shadows || {}).length ||
        block.is_output !== null ||
        children(id).length
      )
        failBlock(
          id,
          'cloud variable getter schema does not match the verified sample',
        );
      return { type: 'cloudVariable', id: block.fields.VAR };
    }
    if (block.type === 'cloud_lists_length') {
      if (
        Object.keys(block.fields || {}).length !== 1 ||
        project.cloud_variables?.[block.fields.VAR]?.type !== 'public_list' ||
        (block.mutation || '') !== '' ||
        Object.keys(block.shadows || {}).length ||
        block.is_output !== null ||
        children(id).length
      )
        failBlock(
          id,
          'cloud list length schema does not match the verified sample',
        );
      return { type: 'cloudListLength', id: block.fields.VAR };
    }
    if (block.type === 'bump') {
      const f = block.fields || {},
        owner = { kind, id: entityId };
      if (
        Object.keys(f).length !== 2 ||
        !validCollisionTarget(project, owner, f.sprite1, true) ||
        !validCollisionTarget(project, owner, f.sprite2, false) ||
        (block.mutation || '') !== '' ||
        Object.keys(block.shadows || {}).length ||
        block.is_output !== null ||
        children(id).length
      )
        failBlock(id, 'collision schema invalid');
      return f.sprite1 === '__self' && f.sprite2 === '__mouse'
        ? { type: 'touchingMouse' }
        : { type: 'collision', first: f.sprite1, second: f.sprite2 };
    }
    if (block.type === 'bump_into_color') {
      const f = block.fields || {},
        owner = { kind, id: entityId };
      if (
        Object.keys(f).length !== 2 ||
        !validCollisionTarget(project, owner, f.sprite, true) ||
        typeof f.color !== 'string' ||
        !/^#[0-9a-f]{6}$/i.test(f.color) ||
        (block.mutation || '') !== '' ||
        Object.keys(block.shadows || {}).length ||
        block.is_output !== null ||
        children(id).length
      )
        failBlock(id, 'invalid color collision schema');
      return { type: 'touchingColor', target: f.sprite, color: f.color };
    }
    if (
      ['username_get', 'get_answer', 'connected_users_get'].includes(block.type)
    ) {
      if (
        Object.keys(block.fields || {}).length ||
        (block.mutation || '') !== '' ||
        Object.keys(block.shadows || {}).length ||
        block.is_output !== null ||
        children(id).length
      )
        failBlock(id, 'username schema does not match the verified sample');
      return {
        type:
          block.type === 'username_get'
            ? 'username'
            : block.type === 'get_answer'
              ? 'answer'
              : 'connectedUsers',
      };
    }
    if (block.type === 'get_time') {
      if (
        Object.keys(block.fields || {}).length !== 1 ||
        ![
          'year',
          'month',
          'date',
          'week',
          'week_num',
          'hour',
          'minute',
          'second',
        ].includes(block.fields.op) ||
        (block.mutation || '') !== '' ||
        Object.keys(block.shadows || {}).length ||
        block.is_output !== null ||
        children(id).length
      )
        failBlock(id, 'time schema does not match the verified sample');
      return { type: 'time', part: block.fields.op };
    }
    if (block.type === 'get_mouse_info') {
      if (
        Object.keys(block.fields || {}).length !== 1 ||
        !['x', 'y'].includes(block.fields.position) ||
        (block.mutation || '') !== '' ||
        Object.keys(block.shadows || {}).length ||
        block.is_output !== null ||
        children(id).length
      )
        failBlock(id, 'invalid mouse position schema');
      return { type: 'mousePosition', axis: block.fields.position };
    }
    const facePredicate = Object.entries(FACE_PREDICATES).find(
      ([, spec]) => spec.block === block.type,
    );
    if (facePredicate) {
      const [type, spec] = facePredicate;
      if (
        Object.keys(block.fields || {}).length !== 1 ||
        !spec.values.includes(block.fields[spec.field]) ||
        (block.mutation || '') !== '' ||
        Object.keys(block.shadows || {}).length ||
        block.is_output !== null ||
        children(id).length
      )
        failBlock(id, 'invalid face recognition predicate schema');
      return { type, value: block.fields[spec.field] };
    }
    if (
      ['get_face_age', 'get_emotion_result', 'get_face_shape_result'].includes(
        block.type,
      )
    ) {
      if (
        Object.keys(block.fields || {}).length ||
        (block.mutation || '') !== '' ||
        Object.keys(block.shadows || {}).length ||
        block.is_output !== null ||
        children(id).length
      )
        failBlock(id, 'invalid face recognition result schema');
      return {
        type: {
          get_face_age: 'faceAge',
          get_emotion_result: 'faceEmotion',
          get_face_shape_result: 'faceShape',
        }[block.type],
      };
    }
    if (block.type === 'get_camera_data') {
      if (
        Object.keys(block.fields || {}).length !== 2 ||
        !validCameraTarget(project, kind, entityId, block.fields.target) ||
        !['motion', 'direction'].includes(block.fields.action_type) ||
        (block.mutation || '') !== '' ||
        Object.keys(block.shadows || {}).length ||
        block.is_output !== null ||
        children(id).length
      )
        failBlock(id, 'invalid camera data schema');
      return {
        type: 'cameraMotion',
        target: block.fields.target,
        action: block.fields.action_type,
      };
    }
    if (block.type === 'mouse_down') {
      if (
        Object.keys(block.fields || {}).length !== 1 ||
        !['click', 'down', 'up'].includes(block.fields.mouse_event_type) ||
        (block.mutation || '') !== '' ||
        Object.keys(block.shadows || {}).length ||
        block.is_output !== null ||
        children(id).length
      )
        failBlock(id, 'mouse event schema does not match the verified sample');
      return { type: 'mouse', event: block.fields.mouse_event_type };
    }
    if (block.type === 'logic_operation') {
      if (
        Object.keys(block.fields || {}).length !== 1 ||
        !['AND', 'OR'].includes(block.fields.OP) ||
        (block.mutation || '') !== '' ||
        block.is_output !== null ||
        Object.keys(block.shadows || {}).some(
          (name) => !['A', 'B'].includes(name),
        ) ||
        children(id).length !== 2
      )
        failBlock(
          id,
          'logical operation schema does not match the verified sample',
        );
      return {
        type: 'logical',
        operator: block.fields.OP,
        left: expression(input(id, 'A', 'value'), scope),
        right: expression(input(id, 'B', 'value'), scope),
      };
    }
    if (block.type === 'get_3') {
      const f = block.fields || {};
      if (
        Object.keys(f).length !== 2 ||
        !validActorAttribute(
          project,
          { kind, id: entityId },
          f.sprite,
          f.attribute,
        ) ||
        (block.mutation || '') !== '' ||
        Object.keys(block.shadows || {}).length ||
        block.is_output !== null ||
        children(id).length
      )
        failBlock(id, 'attribute schema does not match the verified sample');
      return f.sprite === '__self' && ['0', '1', '2'].includes(f.attribute)
        ? { type: 'attribute', attribute: f.attribute }
        : { type: 'actorAttribute', target: f.sprite, attribute: f.attribute };
    }
    if (block.type === 'random' || block.type === 'math_modulo') {
      const names =
        block.type === 'random' ? ['a', 'b'] : ['DIVIDEND', 'DIVISOR'];
      if (
        Object.keys(block.fields || {}).length ||
        (block.mutation || '') !== '' ||
        block.is_output !== null ||
        Object.keys(block.shadows || {}).some(
          (name) => !names.includes(name),
        ) ||
        children(id).length !== 2
      )
        failBlock(
          id,
          'numeric expression schema does not match the verified sample',
        );
      const left = expression(input(id, names[0], 'value'), scope);
      const right = expression(input(id, names[1], 'value'), scope);
      return block.type === 'random'
        ? { type: 'random', from: left, to: right }
        : { type: 'modulo', left, right };
    }
    if (block.type === 'lists_length') {
      if (
        Object.keys(block.fields || {}).length ||
        (block.mutation || '') !== '' ||
        block.is_output !== null ||
        Object.keys(block.shadows || {}).some((name) => name !== 'VAR') ||
        children(id).length !== 1
      )
        failBlock(id, 'list length schema does not match the verified sample');
      const list = expression(input(id, 'VAR', 'value'), scope);
      if (list.type !== 'list')
        failBlock(id, 'list length requires a list reference');
      return {
        type: 'listLength',
        name: list.name,
        ...(list.variableId ? { variableId: list.variableId } : {}),
      };
    }
    if (block.type === 'get_current_costume') {
      if (
        !block.is_shadow ||
        Object.keys(block.fields || {}).length !== 1 ||
        typeof block.fields.style_id !== 'string' ||
        children(id).length
      )
        failBlock(
          id,
          'costume shadow schema does not match the verified sample',
        );
      return { type: 'costume', styleId: block.fields.style_id };
    }
    if (block.type === 'get_current_scene') {
      if (
        !block.is_shadow ||
        Object.keys(block.fields || {}).length !== 1 ||
        !project.theatre.scenes?.[block.fields.scene] ||
        children(id).length
      )
        failBlock(id, 'scene shadow schema does not match the verified sample');
      return { type: 'scene', id: block.fields.scene };
    }
    const extended = runHook('decompileExpression', id, {
      block,
      blocks,
      children,
      input,
      expression,
      statementChain,
      failBlock,
      scope,
      project,
      kind,
      entityId,
      variableRef,
    });
    if (extended !== undefined) return extended;
    failBlock(id, 'unsupported expression block');
  };
  const statementChain = (firstId, scope = new Set()) => {
    const body = [];
    let id = firstId;
    while (id) {
      const block = blocks[id];
      claim(id);
      if (block.type === 'variables_set') {
        const extras = children(id).filter(
          (item) =>
            !(item.type === 'input' && item.input_name === 'VALUE') &&
            item.type !== 'next',
        );
        if (extras.length)
          failBlock(
            id,
            `unexpected connection ${extras[0].input_name || extras[0].type}`,
          );
        const name = variableName(id, 'VAR');
        if (variableById.get(block.fields?.VAR)?.type === 'list')
          failBlock(id, 'list variables cannot use variables_set');
        body.push({
          type: 'set',
          ...variableRef(id, 'VAR'),
          value: expression(input(id, 'VALUE', 'value'), scope),
        });
      } else if (block.type === 'change_variable') {
        if (block.fields?.method !== 'increase')
          failBlock(
            id,
            `unsupported variable change method ${block.fields?.method}`,
          );
        const extras = children(id).filter(
          (item) =>
            !(item.type === 'input' && item.input_name === 'n') &&
            item.type !== 'next',
        );
        if (extras.length)
          failBlock(
            id,
            `unexpected connection ${extras[0].input_name || extras[0].type}`,
          );
        const name = variableName(id, 'valname');
        if (variableById.get(block.fields?.valname)?.type === 'list')
          failBlock(id, 'list variables cannot use change_variable');
        body.push({
          type: 'change',
          ...variableRef(id, 'valname'),
          value: expression(input(id, 'n', 'value'), scope),
        });
      } else if (
        block.type === 'repeat_n_times' ||
        block.type === 'repeat_forever'
      ) {
        const expected =
          block.type === 'repeat_n_times' ? ['times', 'DO'] : ['DO'];
        const extras = children(id).filter(
          (item) => item.type !== 'next' && !expected.includes(item.input_name),
        );
        if (extras.length)
          failBlock(
            id,
            `unexpected connection ${extras[0].input_name || extras[0].type}`,
          );
        const nestedId = children(id).find(
          (item) => item.type === 'input' && item.input_name === 'DO',
        );
        const nested = nestedId ? statementChain(nestedId.child, scope) : [];
        body.push(
          block.type === 'repeat_n_times'
            ? {
                type: 'repeat',
                times: expression(input(id, 'times', 'value'), scope),
                body: nested,
              }
            : { type: 'forever', body: nested },
        );
      } else if (block.type === 'controls_if') {
        const mutation = block.mutation || '';
        if (/<mutation[^>]*\belseif\s*=/.test(mutation))
          failBlock(id, 'elseif branches are not supported');
        const hasElse = /<mutation[^>]*\belse="1"/.test(mutation);
        const allowed = ['IF0', 'DO0', ...(hasElse ? ['ELSE'] : [])];
        const extras = children(id).filter(
          (item) => item.type !== 'next' && !allowed.includes(item.input_name),
        );
        if (extras.length)
          failBlock(
            id,
            `unsupported conditional input ${extras[0].input_name || extras[0].type}`,
          );
        const testId = input(id, 'IF0', 'value');
        const thenChild = children(id).find(
          (item) => item.type === 'input' && item.input_name === 'DO0',
        );
        const elseChild = hasElse
          ? children(id).find(
              (item) => item.type === 'input' && item.input_name === 'ELSE',
            )
          : null;
        body.push({
          type: 'if',
          test: expression(testId, scope),
          then: thenChild ? statementChain(thenChild.child, scope) : [],
          ...(hasElse
            ? { else: elseChild ? statementChain(elseChild.child, scope) : [] }
            : {}),
        });
      } else if (block.type === 'warp') {
        if (
          Object.keys(block.fields || {}).length ||
          (block.mutation || '') !== '' ||
          block.is_output !== null ||
          Object.keys(block.shadows || {}).some((name) => name !== 'DO')
        )
          failBlock(id, 'warp schema does not match the verified sample');
        const inputs = children(id).filter((item) => item.type === 'input');
        if (
          inputs.length > 1 ||
          inputs.some(
            (item) =>
              item.input_type !== 'statement' || item.input_name !== 'DO',
          )
        )
          failBlock(id, 'warp requires one DO statement input');
        const child = inputs[0];
        body.push({
          type: 'warp',
          body: child ? statementChain(child.child, scope) : [],
        });
      } else if (block.type === 'wait' || block.type === 'self_point_towards') {
        const inputName = block.type === 'wait' ? 'time' : 'degrees';
        if (
          Object.keys(block.fields || {}).length ||
          (block.mutation || '') !== '' ||
          block.is_output !== null ||
          Object.keys(block.shadows || {}).some((name) => name !== inputName)
        )
          failBlock(
            id,
            'timed action schema does not match the verified sample',
          );
        const inputs = children(id).filter((item) => item.type === 'input');
        if (
          inputs.length !== 1 ||
          inputs[0].input_type !== 'value' ||
          inputs[0].input_name !== inputName
        )
          failBlock(id, `requires one ${inputName} value input`);
        const value = expression(input(id, inputName, 'value'), scope);
        body.push(
          block.type === 'wait'
            ? { type: 'wait', time: value }
            : { type: 'pointTowards', degrees: value },
        );
      } else if (
        block.type === 'self_go_forward' ||
        block.type === 'set_scale' ||
        block.type === 'set_costume' ||
        block.type === 'self_set_effect_2'
      ) {
        const specs = {
          self_go_forward: ['steps', 'goForward'],
          set_scale: ['scale', 'setScale'],
          set_costume: ['index', 'setCostume'],
          self_set_effect_2: ['val', 'setEffect'],
        };
        const [inputName, kind] = specs[block.type];
        const fields = block.fields || {};
        if (
          block.type === 'self_set_effect_2'
            ? !['0', '1', '2', '3', '4', '5', '6', '7'].includes(
                fields.scope,
              ) || Object.keys(fields).length !== 1
            : Object.keys(fields).length
        )
          failBlock(id, 'statement schema does not match the verified sample');
        if (
          (block.mutation || '') !== '' ||
          block.is_output !== null ||
          Object.keys(block.shadows || {}).some((name) => name !== inputName)
        )
          failBlock(id, 'statement schema does not match the verified sample');
        const inputs = children(id).filter((item) => item.type === 'input');
        if (
          inputs.length !== 1 ||
          inputs[0].input_type !== 'value' ||
          inputs[0].input_name !== inputName
        )
          failBlock(id, `requires one ${inputName} value input`);
        const value = expression(input(id, inputName, 'value'), scope);
        const max =
          fields.scope === '0'
            ? 360
            : fields.scope === '2'
              ? 200
              : ['3', '7'].includes(fields.scope)
                ? null
                : 100;
        const expected = {
          min: 0,
          max,
          precision: 0,
          mod: fields.scope === '0' ? 'false' : null,
        };
        const actual = value.constraints || {
          min: 0,
          max: 200,
          precision: 0,
          mod: null,
        };
        const plain =
          value.type === 'controllerNumber' &&
          Object.keys(expected).every((k) => expected[k] === actual[k]) &&
          Object.keys(actual).length === 4;
        body.push(
          kind === 'goForward'
            ? { type: kind, steps: value }
            : kind === 'setScale'
              ? { type: kind, scale: value }
              : kind === 'setCostume'
                ? { type: kind, index: value }
                : {
                    type: kind,
                    scope: fields.scope,
                    value: plain
                      ? { type: 'number', value: value.value }
                      : value,
                  },
        );
      } else if (block.type === 'self_rotate') {
        if (
          Object.keys(block.fields || {}).length ||
          (block.mutation || '') !== '' ||
          block.is_output !== null ||
          Object.keys(block.shadows || {}).some((name) => name !== 'degrees')
        )
          failBlock(id, 'rotate schema does not match the verified sample');
        if (children(id).filter((item) => item.type === 'input').length !== 1)
          failBlock(id, 'rotate requires one degrees value input');
        body.push({
          type: 'rotate',
          degrees: expression(input(id, 'degrees', 'value'), scope),
        });
      } else if (block.type === 'switch_to_screen') {
        if (
          Object.keys(block.fields || {}).length ||
          (block.mutation || '') !== '' ||
          block.is_output !== null ||
          Object.keys(block.shadows || {}).some((name) => name !== 'screen')
        )
          failBlock(
            id,
            'screen switch schema does not match the verified sample',
          );
        if (children(id).filter((item) => item.type === 'input').length !== 1)
          failBlock(id, 'screen switch requires one screen value input');
        const scene = expression(input(id, 'screen', 'value'), scope);
        if (scene.type !== 'scene')
          failBlock(id, 'screen switch requires a scene shadow');
        body.push({ type: 'switchScreen', sceneId: scene.id });
      } else if (block.type === 'set_theatre_layer') {
        if (
          Object.keys(block.fields || {}).length !== 1 ||
          !['peak', 'bottom', 'previous_level', 'next_level'].includes(
            block.fields.layer,
          ) ||
          (block.mutation || '') !== '' ||
          Object.keys(block.shadows || {}).length ||
          block.is_output !== null ||
          children(id).some((item) => item.type !== 'next')
        )
          failBlock(
            id,
            'theatre layer schema does not match the verified sample',
          );
        body.push({ type: 'theatreLayer', layer: block.fields.layer });
      } else if (block.type === 'show_hide_cloud_list') {
        const fields = block.fields || {};
        const cloud = project.cloud_variables?.[fields.VAR];
        if (
          !cloud ||
          cloud.type !== 'public_list' ||
          Object.keys(fields).length !== 2 ||
          !['show', 'hide'].includes(fields.FUNC) ||
          (block.mutation || '') !== '' ||
          Object.keys(block.shadows || {}).length ||
          block.is_output !== null ||
          children(id).some((item) => item.type !== 'next')
        )
          failBlock(
            id,
            'cloud list visibility schema does not match the verified sample',
          );
        body.push({
          type: fields.FUNC === 'show' ? 'showCloudList' : 'hideCloudList',
          id: fields.VAR,
        });
      } else if (block.type === 'cloud_lists_append') {
        const fields = block.fields || {};
        if (
          Object.keys(fields).length !== 2 ||
          !['first', 'last'].includes(fields.POS) ||
          project.cloud_variables?.[fields.VAR]?.type !== 'public_list' ||
          (block.mutation || '') !== '' ||
          block.is_output !== null ||
          Object.keys(block.shadows || {}).some((name) => name !== 'VALUE') ||
          children(id).filter((item) => item.type === 'input').length !== 1
        )
          failBlock(
            id,
            'cloud list append schema does not match the verified sample',
          );
        body.push({
          type: 'appendCloudList',
          id: fields.VAR,
          ...(fields.POS === 'first' ? { position: 'first' } : {}),
          value: expression(input(id, 'VALUE', 'value'), scope),
        });
      } else if (block.type === 'cloud_lists_delete') {
        const fields = block.fields || {},
          indexed = fields.TYPE === 'nth';
        if (
          Object.keys(fields).length !== 2 ||
          !['nth', 'last', 'all'].includes(fields.TYPE) ||
          project.cloud_variables?.[fields.VAR]?.type !== 'public_list' ||
          (block.mutation || '') !== '' ||
          block.is_output !== null ||
          Object.keys(block.shadows || {}).some(
            (name) => !indexed || name !== 'INDEX',
          ) ||
          children(id).filter((item) => item.type === 'input').length !==
            (indexed ? 1 : 0)
        )
          failBlock(
            id,
            'cloud list delete schema does not match the verified sample',
          );
        body.push({
          type: 'deleteCloudList',
          id: fields.VAR,
          ...(indexed
            ? { index: expression(input(id, 'INDEX', 'value'), scope) }
            : { mode: fields.TYPE }),
        });
      } else if (block.type === 'lists_delete') {
        const mode = block.fields?.TYPE;
        const names = mode === 'first' ? ['VAR', 'INDEX'] : ['VAR'];
        if (
          Object.keys(block.fields || {}).length !== 1 ||
          !['all', 'first', 'last'].includes(mode) ||
          (block.mutation || '') !== '' ||
          block.is_output !== null ||
          Object.keys(block.shadows || {}).some(
            (name) => !names.includes(name),
          ) ||
          children(id).filter((item) => item.type === 'input').length !==
            names.length
        )
          failBlock(
            id,
            'list delete schema does not match the verified sample',
          );
        const list = expression(input(id, 'VAR', 'value'), scope);
        if (list.type !== 'list')
          failBlock(id, 'list deletion requires a list reference');
        body.push({
          type: 'deleteList',
          name: list.name,
          ...(list.variableId ? { variableId: list.variableId } : {}),
          mode,
          ...(mode === 'first'
            ? { index: expression(input(id, 'INDEX', 'value'), scope) }
            : {}),
        });
      } else if (block.type === 'lists_append') {
        if (
          Object.keys(block.fields || {}).length ||
          (block.mutation || '') !== '' ||
          block.is_output !== null ||
          Object.keys(block.shadows || {}).some(
            (name) => !['VAR', 'VALUE'].includes(name),
          ) ||
          children(id).filter((item) => item.type === 'input').length !== 2
        )
          failBlock(
            id,
            'list append schema does not match the verified sample',
          );
        const list = expression(input(id, 'VAR', 'value'), scope);
        if (list.type !== 'list')
          failBlock(id, 'list append requires a list reference');
        body.push({
          type: 'appendList',
          name: list.name,
          ...(list.variableId ? { variableId: list.variableId } : {}),
          value: expression(input(id, 'VALUE', 'value'), scope),
        });
      } else if (block.type === 'lists_insert_value') {
        if (
          Object.keys(block.fields || {}).length ||
          (block.mutation || '') !== '' ||
          block.is_output !== null ||
          Object.keys(block.shadows || {}).some(
            (name) => !['VAR', 'VALUE', 'INDEX'].includes(name),
          ) ||
          children(id).filter((item) => item.type === 'input').length !== 3
        )
          failBlock(
            id,
            'list insert schema does not match the verified sample',
          );
        const list = expression(input(id, 'VAR', 'value'), scope);
        if (list.type !== 'list')
          failBlock(id, 'list insert requires a list reference');
        body.push({
          type: 'insertList',
          name: list.name,
          ...(list.variableId ? { variableId: list.variableId } : {}),
          value: expression(input(id, 'VALUE', 'value'), scope),
          index: expression(input(id, 'INDEX', 'value'), scope),
        });
      } else if (block.type === 'cloud_variables_set') {
        const fields = block.fields || {};
        if (
          Object.keys(fields).length !== 1 ||
          !['private', 'public'].includes(
            project.cloud_variables?.[fields.VAR]?.type,
          ) ||
          (block.mutation || '') !== '' ||
          block.is_output !== null ||
          Object.keys(block.shadows || {}).some((name) => name !== 'VALUE') ||
          children(id).filter((item) => item.type === 'input').length !== 1
        )
          failBlock(
            id,
            'cloud variable setter schema does not match the verified sample',
          );
        body.push({
          type: 'setCloudVariable',
          id: fields.VAR,
          value: expression(input(id, 'VALUE', 'value'), scope),
        });
      } else if (block.type === 'mirror') {
        const fields = block.fields || {};
        const scene =
          kind === 'scenes'
            ? entityId
            : project.theatre.actors[entityId]?.scene;
        if (
          Object.keys(fields).length !== 1 ||
          (!(fields.sprite === '__self' && kind === 'actors') &&
            (!project.theatre.actors?.[fields.sprite] ||
              project.theatre.actors[fields.sprite].scene !== scene)) ||
          (block.mutation || '') !== '' ||
          Object.keys(block.shadows || {}).length ||
          block.is_output !== null ||
          children(id).some((item) => item.type !== 'next')
        )
          failBlock(id, 'mirror schema does not match the verified sample');
        body.push({ type: 'mirror', actorId: fields.sprite });
      } else if (block.type === 'stop') {
        const fields = block.fields || {};
        if (
          Object.keys(fields).length !== 1 ||
          !['0', '1', '2', '3'].includes(fields.scope) ||
          (block.mutation || '') !== '' ||
          Object.keys(block.shadows || {}).length ||
          block.is_output !== null ||
          children(id).some((item) => item.type !== 'next') ||
          (['0', '1'].includes(fields.scope) && children(id).length)
        )
          failBlock(id, 'invalid stop schema');
        body.push({ type: 'stop', scope: fields.scope });
      } else if (
        block.type === 'set_scene_transition' ||
        block.type === 'self_prev_next_style'
      ) {
        const fields = block.fields || {};
        if (
          Object.keys(fields).length !== 1 ||
          (block.type === 'set_scene_transition'
            ? fields.transition !== 'fadeInOut'
            : !['next', 'prev'].includes(fields.prev_or_next)) ||
          (block.mutation || '') !== '' ||
          Object.keys(block.shadows || {}).length ||
          block.is_output !== null ||
          children(id).some((item) => item.type !== 'next')
        )
          failBlock(id, 'statement schema does not match the verified sample');
        body.push(
          block.type === 'set_scene_transition'
            ? { type: 'sceneTransition', transition: 'fadeInOut' }
            : {
                type:
                  fields.prev_or_next === 'next'
                    ? 'nextCostume'
                    : 'previousCostume',
              },
        );
      } else if (block.type === 'self_change_coordinate') {
        const fields = block.fields || {};
        if (
          Object.keys(fields).length !== 2 ||
          !['increase', 'decrease'].includes(fields.increase) ||
          !['x', 'y'].includes(fields.coordinary) ||
          (block.mutation || '') !== '' ||
          block.is_output !== null ||
          Object.keys(block.shadows || {}).some((name) => name !== 'value') ||
          children(id).filter((item) => item.type === 'input').length !== 1
        )
          failBlock(
            id,
            'coordinate change schema does not match the verified sample',
          );
        body.push({
          type: 'changeCoordinate',
          axis: fields.coordinary,
          ...(fields.increase === 'decrease' ? { direction: 'decrease' } : {}),
          value: expression(input(id, 'value', 'value'), scope),
        });
      } else if (block.type === 'procedures_2_callnoreturn') {
        const name = block.fields?.NAME;
        const names = [
          ...(block.mutation || '').matchAll(
            /<procedures_2_parameter_shadow\s+name="([^"]+)"\s*\/>/g,
          ),
        ].map((match) => decodeMutationValue(id, match[1]));
        const args = [];
        for (let index = 0; index < names.length; index++)
          args.push(expression(input(id, `ARG${index}`, 'value'), scope));
        const actual = children(id).filter(
          (item) => item.type === 'input' && /^ARG\d+$/.test(item.input_name),
        );
        if (actual.length !== names.length)
          failBlock(id, 'call argument count does not match mutation');
        body.push({ type: 'call', name, parameters: names, args });
      } else if (
        block.type === 'self_pen_up' ||
        block.type === 'self_pen_down'
      ) {
        if (
          Object.keys(block.fields || {}).length ||
          (block.mutation || '') !== '' ||
          Object.keys(block.shadows || {}).length
        )
          failBlock(id, 'pen block schema does not match the verified sample');
        if (children(id).some((item) => item.type !== 'next'))
          failBlock(id, 'pen block must not have inputs');
        body.push({ type: block.type === 'self_pen_up' ? 'penUp' : 'penDown' });
      } else if (block.type === 'hide_ranking') {
        if (
          Object.keys(block.fields || {}).length ||
          (block.mutation || '') !== '' ||
          Object.keys(block.shadows || {}).length ||
          block.is_output !== null ||
          children(id).some((item) => item.type !== 'next')
        )
          failBlock(id, 'ranking schema does not match the verified sample');
        body.push({ type: 'hideRanking' });
      } else if (block.type === 'show_ranking') {
        const fields = block.fields || {};
        if (
          Object.keys(fields).length !== 1 ||
          project.cloud_variables?.[fields.VAR]?.type !== 'private' ||
          (block.mutation || '') !== '' ||
          Object.keys(block.shadows || {}).length ||
          block.is_output !== null ||
          children(id).some((item) => item.type !== 'next')
        )
          failBlock(id, 'ranking schema does not match the verified sample');
        body.push({ type: 'showRanking', id: fields.VAR });
      } else if (block.type === 'tell') {
        const fields = block.fields || {};
        const inputs = children(id).filter((item) => item.type === 'input');
        const scene =
          kind === 'scenes'
            ? entityId
            : project.theatre.actors[entityId]?.scene;
        if (
          Object.keys(fields).length !== 1 ||
          fields.sprite === entityId ||
          !project.theatre.actors?.[fields.sprite] ||
          project.theatre.actors[fields.sprite].scene !== scene ||
          (block.mutation || '') !== '' ||
          Object.keys(block.shadows || {}).some((name) => name !== 'DO') ||
          block.is_output !== null ||
          inputs.length > 1 ||
          inputs.some(
            (item) =>
              item.input_type !== 'statement' || item.input_name !== 'DO',
          )
        )
          failBlock(id, 'tell schema does not match the verified sample');
        body.push({
          type: 'tell',
          actorId: fields.sprite,
          body: inputs.length ? statementChain(inputs[0].child, scope) : [],
        });
      } else if (block.type === 'self_broadcast_and_wait') {
        if (
          Object.keys(block.fields || {}).length ||
          (block.mutation || '') !== '' ||
          block.is_output !== null ||
          Object.keys(block.shadows || {}).some((name) => name !== 'message') ||
          children(id).filter((item) => item.type === 'input').length !== 1
        )
          failBlock(id, 'broadcast schema does not match the verified sample');
        body.push({ type: 'broadcastAndWait', ...messageInput(id, scope) });
      } else if (block.type === 'set_fill_style') {
        const fields = block.fields || {};
        if (
          Object.keys(fields).length !== 1 ||
          typeof fields.color !== 'string' ||
          !/^#[0-9a-f]{6}$/i.test(fields.color) ||
          (block.mutation || '') !== '' ||
          Object.keys(block.shadows || {}).length ||
          block.is_output !== null ||
          children(id).some((item) => item.type !== 'next')
        )
          failBlock(id, 'fill color schema does not match the verified sample');
        body.push({ type: 'setFillColor', color: fields.color });
      } else if (block.type === 'set_camera_status') {
        if (
          Object.keys(block.fields || {}).length !== 1 ||
          !['true', 'false'].includes(block.fields.status) ||
          (block.mutation || '') !== '' ||
          Object.keys(block.shadows || {}).length ||
          block.is_output !== null ||
          children(id).some((item) => item.type === 'input')
        )
          failBlock(id, 'invalid camera status schema');
        body.push({
          type: block.fields.status === 'true' ? 'cameraOn' : 'cameraOff',
        });
      } else if (block.type === 'set_camera_opcity') {
        if (
          Object.keys(block.fields || {}).length ||
          (block.mutation || '') !== '' ||
          block.is_output !== null ||
          Object.keys(block.shadows || {}).some((name) => name !== 'opcity') ||
          children(id).filter((item) => item.type === 'input').length !== 1
        )
          failBlock(id, 'invalid camera opacity schema');
        body.push({
          type: 'cameraOpacity',
          value: expression(input(id, 'opcity', 'value'), scope),
        });
      } else if (block.type === 'capture_or_upload_face_pic') {
        if (
          Object.keys(block.fields || {}).length ||
          (block.mutation || '') !== '' ||
          Object.keys(block.shadows || {}).length ||
          block.is_output !== null ||
          children(id).some((item) => item.type === 'input')
        )
          failBlock(id, 'invalid face capture schema');
        body.push({ type: 'captureFace' });
      } else if (block.type === 'self_ask') {
        if (
          Object.keys(block.fields || {}).length ||
          (block.mutation || '') !== '' ||
          block.is_output !== null ||
          Object.keys(block.shadows || {}).some((name) => name !== 'text') ||
          children(id).filter((item) => item.type === 'input').length !== 1
        )
          failBlock(id, 'ask schema does not match the verified sample');
        body.push({
          type: 'ask',
          text: expression(input(id, 'text', 'value'), scope),
        });
      } else if (
        block.type === 'clear_drawing' ||
        block.type === 'self_set_pen_color'
      ) {
        const fields = block.fields || {};
        if (
          (block.type === 'clear_drawing'
            ? Object.keys(fields).length !== 0
            : Object.keys(fields).length !== 1 ||
              typeof fields.color !== 'string' ||
              !/^#[0-9a-f]{6}$/i.test(fields.color)) ||
          (block.mutation || '') !== '' ||
          Object.keys(block.shadows || {}).length ||
          block.is_output !== null ||
          children(id).some((item) => item.type !== 'next')
        )
          failBlock(
            id,
            'pen statement schema does not match the verified sample',
          );
        body.push(
          block.type === 'clear_drawing'
            ? { type: 'clearDrawing' }
            : { type: 'setPenColor', color: fields.color },
        );
      } else if (block.type === 'self_set_pen_size') {
        if (
          Object.keys(block.fields || {}).length ||
          (block.mutation || '') !== '' ||
          block.is_output !== null ||
          Object.keys(block.shadows || {}).some((name) => name !== 'size') ||
          children(id).filter((item) => item.type === 'input').length !== 1
        )
          failBlock(id, 'pen size schema does not match the verified sample');
        body.push({
          type: 'setPenSize',
          size: expression(input(id, 'size', 'value'), scope),
        });
      } else if (block.type === 'self_move_to') {
        if (
          Object.keys(block.fields || {}).length ||
          (block.mutation || '') !== '' ||
          block.is_output !== null
        )
          failBlock(id, 'move block schema does not match the verified sample');
        if (
          Object.keys(block.shadows || {}).some(
            (name) => !['x', 'y'].includes(name),
          )
        )
          failBlock(id, 'unexpected move shadow input');
        const inputs = children(id).filter((item) => item.type === 'input');
        if (
          inputs.length !== 2 ||
          inputs.some(
            (item) =>
              item.input_type !== 'value' ||
              !['x', 'y'].includes(item.input_name),
          )
        )
          failBlock(id, 'move requires exactly x and y value inputs');
        body.push({
          type: 'moveTo',
          x: expression(input(id, 'x', 'value'), scope),
          y: expression(input(id, 'y', 'value'), scope),
        });
      } else if (
        block.type === 'self_appear' ||
        block.type === 'self_disappear'
      ) {
        if (
          Object.keys(block.fields || {}).length ||
          (block.mutation || '') !== '' ||
          Object.keys(block.shadows || {}).length ||
          block.is_output !== null ||
          children(id).some((item) => item.type !== 'next')
        )
          failBlock(
            id,
            'visibility block schema does not match the verified sample',
          );
        body.push({
          type: block.type === 'self_appear' ? 'appear' : 'disappear',
        });
      } else if (block.type === 'show_hide_variable') {
        const fields = block.fields || {};
        if (
          Object.keys(fields).length !== 2 ||
          !['show', 'hide'].includes(fields.FUNC) ||
          (block.mutation || '') !== '' ||
          Object.keys(block.shadows || {}).length ||
          block.is_output !== null ||
          children(id).some((item) => item.type !== 'next')
        )
          failBlock(
            id,
            'variable visibility schema does not match the verified sample',
          );
        body.push({
          type: fields.FUNC === 'show' ? 'showVariable' : 'hideVariable',
          ...variableRef(id, 'VAR'),
        });
      } else {
        const extended = runHook('decompileStatement', id, {
          block,
          blocks,
          children,
          input,
          expression,
          statementChain,
          failBlock,
          scope,
          project,
          kind,
          entityId,
          variableRef,
        });
        if (extended === undefined)
          failBlock(id, 'unsupported statement block');
        body.push(extended);
      }
      const next = children(id).filter((item) => item.type === 'next');
      if (next.length > 1) failBlock(id, 'multiple next connections');
      id = next[0]?.child || null;
    }
    return body;
  };

  const roots = Object.entries(blocks)
    .filter(([, block]) => block.parent_id == null)
    .map(([id]) => id);
  const scripts = [];
  const functions = [];
  const looseParameters = [];
  const functionNames = new Set();
  for (const id of roots) {
    const block = blocks[id];
    if (block.type === 'procedures_2_parameter') {
      if (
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
        children(id).length
      )
        failBlock(
          id,
          'loose parameter schema does not match the verified sample',
        );
      looseParameters.push({ block: structuredClone(block) });
      claim(id);
      continue;
    }
    if (block.type === 'procedures_2_defnoreturn') {
      claim(id);
      const name = block.fields?.NAME;
      if (typeof name !== 'string' || !name)
        failBlock(id, 'function name is missing');
      if (functionNames.has(name)) failBlock(id, `duplicate function ${name}`);
      functionNames.add(name);
      const params = [
        ...(block.mutation || '').matchAll(/<arg\s+name="([^"]+)"\s*\/>/g),
      ].map((match) => decodeMutationValue(id, match[1]));
      const scope = new Set(params);
      const stackChild = children(id).find(
        (item) => item.type === 'input' && item.input_name === 'STACK',
      );
      const paramConnections = children(id).filter(
        (item) => item.type === 'input' && /^PARAMS\d+$/.test(item.input_name),
      );
      if (paramConnections.length !== params.length)
        failBlock(
          id,
          'parameter signature block count does not match mutation',
        );
      for (let index = 0; index < params.length; index++) {
        const parameterId = input(id, `PARAMS${index}`, 'value');
        const parameter = blocks[parameterId];
        if (
          parameter.type !== 'procedures_2_stable_parameter' ||
          parameter.fields?.param_name !== params[index]
        )
          failBlock(
            parameterId,
            `parameter signature mismatch at PARAMS${index}`,
          );
        claim(parameterId);
      }
      const allowed = ['STACK', ...params.map((_, index) => `PARAMS${index}`)];
      const unexpected = children(id).find(
        (item) => item.type === 'input' && !allowed.includes(item.input_name),
      );
      if (unexpected)
        failBlock(id, `unexpected function input ${unexpected.input_name}`);
      functions.push({
        name,
        parameters: params,
        body: stackChild ? statementChain(stackChild.child, scope) : [],
      });
      continue;
    }
    if (block.type === 'self_listen') {
      if (
        Object.keys(block.fields || {}).length ||
        (block.mutation || '') !== '' ||
        block.is_output !== null ||
        Object.keys(block.shadows || {}).some(
          (name) => !['message', 'DO'].includes(name),
        )
      )
        failBlock(
          id,
          'message event schema does not match the verified sample',
        );
      const outgoing = children(id);
      if (
        outgoing.some(
          (item) =>
            item.type !== 'input' ||
            !['message', 'DO'].includes(item.input_name),
        ) ||
        outgoing.filter((item) => item.input_name === 'DO').length > 1 ||
        outgoing.some(
          (item) => item.input_name === 'DO' && item.input_type !== 'statement',
        )
      )
        failBlock(id, 'invalid message event connections');
      const message = messageInput(id);
      const body = outgoing.find((item) => item.input_name === 'DO');
      scripts.push({
        event: 'message',
        ...message,
        body: body ? statementChain(body.child) : [],
      });
      claim(id);
      continue;
    }
    if (block.type === 'start_as_a_mirror') {
      if (
        Object.keys(block.fields || {}).length ||
        (block.mutation || '') !== '' ||
        block.is_output !== null ||
        Object.keys(block.shadows || {}).some((name) => name !== 'DO')
      )
        failBlock(
          id,
          'mirror start event schema does not match the verified sample',
        );
      const outgoing = children(id);
      if (
        outgoing.length > 1 ||
        outgoing.some(
          (item) =>
            item.type !== 'input' ||
            item.input_type !== 'statement' ||
            item.input_name !== 'DO',
        )
      )
        failBlock(id, 'mirror start event requires a DO statement input');
      scripts.push({
        event: 'mirrorStart',
        body: outgoing.length ? statementChain(outgoing[0].child) : [],
      });
      claim(id);
      continue;
    }
    if (block.type === 'sprite_on_tap') {
      if (
        Object.keys(block.fields || {}).length !== 2 ||
        block.fields.actor !== '__self' ||
        block.fields.type !== 'mouse_click' ||
        (block.mutation || '') !== '' ||
        block.is_output !== null ||
        Object.keys(block.shadows || {}).some((name) => name !== 'DO')
      )
        failBlock(
          id,
          'sprite click event schema does not match the verified sample',
        );
      const outgoing = children(id);
      if (
        outgoing.length > 1 ||
        outgoing.some(
          (item) =>
            item.type !== 'input' ||
            item.input_type !== 'statement' ||
            item.input_name !== 'DO',
        )
      )
        failBlock(id, 'sprite click event requires a DO statement input');
      scripts.push({
        event: 'spriteClick',
        body: outgoing.length ? statementChain(outgoing[0].child) : [],
      });
      claim(id);
      continue;
    }
    if (block.type === 'backdrop_on_change') {
      if (
        Object.keys(block.fields || {}).length !== 1 ||
        typeof block.fields.sprite !== 'string' ||
        !project.theatre.scenes?.[block.fields.sprite] ||
        (block.mutation || '') !== '' ||
        block.is_output !== null ||
        Object.keys(block.shadows || {}).some((name) => name !== 'DO')
      )
        failBlock(
          id,
          'backdrop event schema does not match the verified sample',
        );
      const inputs = children(id).filter((item) => item.type === 'input');
      if (
        inputs.length > 1 ||
        inputs.some(
          (item) => item.input_type !== 'statement' || item.input_name !== 'DO',
        )
      )
        failBlock(id, 'backdrop event requires one DO statement input');
      const child = inputs[0];
      scripts.push({
        event: 'backdropChange',
        sceneId: block.fields.sprite,
        body: child ? statementChain(child.child) : [],
      });
      claim(id);
      continue;
    }
    if (block.type !== 'start_on_click') {
      const extendedEvent = runHook('decompileEvent', id, {
        block,
        children,
        input,
        expression,
        statementChain,
        failBlock,
        project,
        kind,
        entityId,
      });
      if (extendedEvent === undefined)
        failBlock(id, 'unsupported top-level event');
      claim(id);
      scripts.push(extendedEvent);
      continue;
    }
    claim(id);
    const outgoing = children(id);
    if (outgoing.some((item) => item.type !== 'next'))
      failBlock(id, 'unexpected event input');
    const next = outgoing.filter((item) => item.type === 'next');
    if (next.length > 1) failBlock(id, 'multiple next connections');
    scripts.push({
      event: 'start',
      body: next.length ? statementChain(next[0].child) : [],
    });
  }
  for (const id of Object.keys(blocks))
    if (!visited.has(id)) failBlock(id, 'unreachable block');
  const uniqueVariables = new Map(
    sourceVariables.map((variable) => [variable.id, variable]),
  );
  for (const fn of functions) {
    const stack = roots
      .map((id) => blocks[id])
      .find(
        (block) =>
          block.type === 'procedures_2_defnoreturn' &&
          block.fields.NAME === fn.name,
      );
    const blockId = roots.find((id) => blocks[id] === stack);
    const definition = blocks[blockId];
    const callNames = Object.values(blocks).filter(
      (block) =>
        block.type === 'procedures_2_callnoreturn' &&
        block.fields?.NAME === fn.name,
    );
    for (const call of callNames) {
      const argNames = [
        ...(call.mutation || '').matchAll(
          /<procedures_2_parameter_shadow\s+name="([^"]+)"\s*\/>/g,
        ),
      ].map((match) => decodeMutationValue(call.id, match[1]));
      if (
        argNames.length !== fn.parameters.length ||
        argNames.some((name, index) => name !== fn.parameters[index])
      )
        failBlock(call.id, `call signature does not match function ${fn.name}`);
    }
    if (!definition) throw new Error(`Missing function definition ${fn.name}`);
  }
  for (const block of Object.values(blocks))
    if (
      block.type === 'procedures_2_callnoreturn' &&
      !functionNames.has(block.fields?.NAME)
    )
      failBlock(block.id, `unknown function ${block.fields?.NAME}`);
  return {
    version: 1,
    variables: [...uniqueVariables.values()],
    entities: [
      {
        kind,
        id: entityId,
        scripts,
        ...(functions.length ? { functions } : {}),
        ...(looseParameters.length ? { looseParameters } : {}),
      },
    ],
  };
}

function decompileProjectEntity(project, kind, entityId) {
  return decompileEntity(project, kind, entityId);
}

function writeDecompiled(project, kind, entityId, outputPath) {
  const source = decompileEntity(project, kind, entityId);
  fs.writeFileSync(outputPath, JSON.stringify(source, null, 2) + '\n', {
    flag: 'wx',
  });
  return source;
}

module.exports = { decompileEntity, decompileProjectEntity, writeDecompiled };
