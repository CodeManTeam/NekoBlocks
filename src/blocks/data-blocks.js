const { randomUUID } = require('node:crypto');

// Shapes and dropdown values from the local Kitten4 Blockly definitions.
const specs = {
  shadowNumber: { block:'shadow_number', inputs:[['value','VALUE','number']] },
  shadowText: { block:'shadow_text', inputs:[['value','VALUE','text']] },
  boolValue: { block: 'logic_boolean', field: 'BOOL', values: ['TRUE','FALSE'], inputs: [], boolean: true },
  boolNot: { block: 'logic_negate', inputs: [['value','BOOL','boolean']], boolean: true },
  rankingIs: { block: 'is_ranking_show_hide', field: 'VAL', values: ['show','hide'], inputs: [], boolean: true },
  listIndexOf: { block: 'lists_index_of', inputs: [['list','VAR','list'],['value','VALUE','number']] },
  listContains: { block: 'lists_is_exist', inputs: [['list','VAR','list'],['value','VALUE','number']], boolean: true },
  runningDevice: { block: 'get_running_device', inputs: [] },
  stageInfo: { block: 'get_stage_info', field: 'info', values: ['width','height'], inputs: [] },
  timerValue: { block: 'get_timer', inputs: [] },
  voiceVolume: { block: 'get_voice_volume', inputs: [] },
  deviceOrientation: { block: 'get_orientation', field: 'axis', values: ['X','Y'], inputs: [] },
  atBoundary: { block: 'self_out_of_boundary', field: 'boundary', values: ['0','1','2','3','4'], inputs: [], boolean: true },
  isRunningDevice: { block: 'check_running_device', field: 'device', values: ['mobile','computer','tablet'], inputs: [], boolean: true },
  userId: { block: 'user_id_get', inputs: [] },
  mathUnary: { block: 'math_single', field: 'OP', values: ['ROOT','ABS','NEG','LN','LOG10','EXP','POW10'], inputs: [['value','NUM','number']] },
  mathRound: { block: 'math_round', field: 'OP', values: ['ROUND','ROUNDUP','ROUNDDOWN'], inputs: [['value','NUM','number']] },
  numberIs: { block: 'math_number_property', field: 'PROPERTY', values: ['EVEN','ODD','PRIME','WHOLE','POSITIVE','NEGATIVE'], inputs: [['value','NUMBER_TO_CHECK','number']], boolean: true },
  isDivisible: { block: 'divisible_by', inputs: [['value','NUMBER_TO_CHECK','number'],['divisor','DIVISOR','number']], boolean: true },
  textLength: { block: 'text_length', inputs: [['value','VALUE','text']] },
  textContains: { block: 'text_contain', inputs: [['text','TEXT1','text'],['part','TEXT2','text']], boolean: true },
  calculateText: { block: 'calculate', inputs: [['value','input','text']] },
  convertType: { block: 'convert_type', field: 'type', values: ['number','string','boolean'], inputs: [['value','original_value','text']] },
  splitText: { block: 'text_split', inputs: [['text','TEXT_TO_SPLIT','text'],['separator','SPLIT_TEXT','text']] },
  selectText: { block: 'text_select', inputs: [['text','string','text'],['start','char_start_index','number'],['end','char_end_index','number']] },
};
const actions = {
  timerControl: { block: 'set_timer_state', field: 'actions', values: ['start','stop','reset'] },
  timerVisibility: { block: 'show_hide_timer', field: 'state', values: ['show','hide'] },
  voiceDetection: { block: 'enable_voice_detection', field: 'state', values: ['open','close'] },
};
const actionBlocks = new Map(Object.entries(actions).map(([name, spec]) => [spec.block, [name, spec]]));
const cloudSpecs = {
  cloudItem: { block: 'cloud_lists_get_value', inputs: [['index','INDEX']], indexed: true },
  cloudIndexOf: { block: 'cloud_lists_index_of', inputs: [['value','VALUE']] },
  cloudContains: { block: 'cloud_lists_is_exist', inputs: [['value','VALUE']], boolean: true },
  insertCloudList: { block: 'cloud_lists_insert_value', inputs: [['value','VALUE'],['index','INDEX']], statement: true },
  replaceCloudItem: { block: 'cloud_lists_replace', inputs: [['index','INDEX'],['value','VALUE']], indexed: true, statement: true },
};
const cloudBlocks = new Map(Object.entries(cloudSpecs).map(([name, spec]) => [spec.block, [name, spec]]));
const byBlock = new Map(Object.entries(specs).map(([name,spec]) => [spec.block, [name,spec]]));
const reserved = ['listRef', 'replaceListItem', 'replaceListLast', 'copyList', 'showList', 'hideList', 'showLegacyVar', 'hideLegacyVar', 'changeCloud', 'showCloudVariable', 'hideCloudVariable', 'distanceTo', 'actorHidden', 'screenIs', 'screenIsValue', 'textChars', 'logicAnd', 'logicOr', 'notEquals', 'connectedUsers', 'cloudLastItem', 'replaceCloudLast', ...Object.keys(specs), ...Object.keys(actions), ...Object.keys(cloudSpecs)];
const booleanTypes = ['actorHidden', 'screenIs', 'screenIsValue', 'logical', ...Object.keys(specs).filter(name => specs[name].boolean), ...Object.keys(cloudSpecs).filter(name => cloudSpecs[name].boolean)];

function isBooleanNode(node) {
  const registered = require('./block-extensions').extensions.flatMap(extension => extension.booleanTypes || []);
  return !!node && (['compare','keyPressed','touchingMouse','collision','touchingColor','mouse','logical','faceEmotionIs','faceShapeIs','faceGenderIs','faceGlassesIs'].includes(node.type) || registered.includes(node.type));
}

function validActorTarget(target, special, ctx) {
  if (target === special) return true;
  const actor = ctx.project.theatre?.actors?.[target];
  const owner = ctx.project.theatre?.[ctx.kind || ctx.entity.kind]?.[ctx.entityId || ctx.entity.id];
  const sceneId = (ctx.kind || ctx.entity.kind) === 'scenes' ? (ctx.entityId || ctx.entity.id) : owner?.scene;
  return !!sceneId && !!actor && actor.scene === sceneId;
}

function parseExpression(node, ctx) {
  if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 'connectedUsers') {
    if (node.arguments.length !== 0) ctx.fail(node, 'connectedUsers expects no arguments');
    return {type:'connectedUsers'};
  }
  if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 'notEquals') {
    if (node.arguments.length !== 2) ctx.fail(node, 'notEquals expects two arguments');
    return {type:'compare', operator:'NEQ', left:ctx.expression(node.arguments[0],ctx.scope), right:ctx.expression(node.arguments[1],ctx.scope)};
  }
  if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && ['logicAnd','logicOr'].includes(node.callee.name)) {
    if (node.arguments.length !== 2) ctx.fail(node, `${node.callee.name} requires two boolean expressions`);
    const left=ctx.expression(node.arguments[0],ctx.scope), right=ctx.expression(node.arguments[1],ctx.scope);
    if (!isBooleanNode(left) || !isBooleanNode(right)) ctx.fail(node, `${node.callee.name} requires two boolean expressions`);
    return {type:'logical', operator:node.callee.name === 'logicAnd' ? 'AND' : 'OR', left, right};
  }
  if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 'cloudLastItem') {
    const arg=node.arguments[0];
    if (node.arguments.length !== 1 || arg.type !== 'Literal' || ctx.project.cloud_variables?.[arg.value]?.type !== 'public_list') ctx.fail(node, 'cloudLastItem requires a public cloud list ID');
    return {type:'cloudItem', id:arg.value, mode:'last'};
  }
  if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 'textChars') {
    if (![2,3].includes(node.arguments.length)) ctx.fail(node, 'textChars requires text, start, and optional end');
    return { type:'textChars', text:ctx.expression(node.arguments[0],ctx.scope), indices:node.arguments.slice(1).map(a=>ctx.expression(a,ctx.scope)) };
  }
  if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 'screenIs') {
    const [scene, state] = node.arguments;
    if (node.arguments.length !== 2 || scene.type !== 'Literal' || !ctx.project.theatre?.scenes?.[scene.value] || state.type !== 'Literal' || !['true','false'].includes(state.value)) ctx.fail(node, 'screenIs requires an existing scene ID and true or false string');
    return { type: 'screenIs', sceneId: scene.value, state: state.value };
  }
  if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 'screenIsValue') {
    const [scene, state] = node.arguments;
    if (node.arguments.length !== 2 || state.type !== 'Literal' || !['true','false'].includes(state.value)) ctx.fail(node, 'screenIsValue requires a scene expression and true or false string');
    return { type:'screenIsValue', scene:ctx.expression(scene, ctx.scope), state:state.value };
  }
  if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && ['distanceTo', 'actorHidden'].includes(node.callee.name)) {
    const type = node.callee.name, a = node.arguments[0], special = type === 'distanceTo' ? '__mouse' : '__self';
    if (node.arguments.length !== 1 || a.type !== 'Literal' || typeof a.value !== 'string' || !validActorTarget(a.value, special, ctx)) ctx.fail(node, `${type} requires ${special} or an actor in the same scene`);
    return { type, target: a.value };
  }
  if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && Object.hasOwn(cloudSpecs, node.callee.name) && !cloudSpecs[node.callee.name].statement) return parseCloud(node.callee.name, node.arguments, ctx, node);
  if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 'listRef') {
    const arg = node.arguments[0];
    const variable = arg?.type === 'Literal' && typeof arg.value === 'string' && ctx.project.variables?.[arg.value];
    if (node.arguments.length !== 1 || !variable || (!variable.is_global && variable.current_entity !== ctx.entityId) || variable.type !== 'list') ctx.fail(node, 'listRef requires an existing global list ID or accessible local list ID');
    const ambiguous = Object.values(ctx.project.variables).filter(v => v.is_global && v.name === variable.name).length > 1;
    return { type: 'list', name: variable.name, ...(!variable.is_global || ambiguous ? { variableId:arg.value } : {}) };
  }
  if (node.type !== 'CallExpression' || node.callee.type !== 'Identifier' || !Object.hasOwn(specs, node.callee.name)) return;
  const name = node.callee.name, spec = specs[name], args = node.arguments;
  const offset = spec.field ? 1 : 0;
  if (args.length !== spec.inputs.length + offset) ctx.fail(node, `${name} expects ${spec.inputs.length + offset} arguments`);
  const result = { type: name };
  if (spec.field) {
    if (args[0].type !== 'Literal' || !spec.values.includes(args[0].value)) ctx.fail(node, `Invalid ${name} option; expected ${spec.values.join(', ')}`);
    result.option = args[0].value;
  }
  for (let i = 0; i < spec.inputs.length; i++) {
    const [key, , kind] = spec.inputs[i];
    result[key] = ctx.expression(args[i + offset], ctx.scope);
    if (kind === 'list' && result[key].type !== 'list') ctx.fail(args[i + offset], `${name} requires listRef(ID)`);
    if (kind === 'boolean' && !isBooleanNode(result[key])) ctx.fail(args[i + offset], `${name} requires a boolean expression`);
  }
  return result;
}

function compileExpression(node, ctx) {
  if (node.type === 'textChars') {
    if (!Array.isArray(node.indices) || ![1,2].includes(node.indices.length) || !node.text) throw new Error('Invalid textChars inputs');
    const shadows={ STRING:`<shadow type="text" id="${randomUUID()}"><field name="TEXT"/></shadow>` };
    node.indices.forEach((_, i) => { shadows[`NUM${i}`] = ctx.numberShadow(); });
    const id=ctx.add('text_select_changeable',{}, {mutation:`<mutation items="${node.indices.length}"/>`,shadows});
    ctx.expression(node.text,id,'STRING',ctx.scope);
    node.indices.forEach((value,i)=>ctx.expression(value,id,`NUM${i}`,ctx.scope));
    return id;
  }
  if (node.type === 'screenIs') {
    if (!ctx.project.theatre?.scenes?.[node.sceneId] || !['true','false'].includes(node.state)) throw new Error('Invalid screenIs scene or state');
    const id = ctx.add('check_screen', { is_stay: node.state }, { shadows: { screen: `<shadow type="get_sensing_current_scene" id="${randomUUID()}"><field name="scene">${ctx.escapeXml(node.sceneId)}</field></shadow>` } });
    ctx.expression({ type:'sensingScene', sceneId:node.sceneId }, id, 'screen', ctx.scope);
    return id;
  }
  if (node.type === 'screenIsValue') {
    if (!['true','false'].includes(node.state)) throw new Error('Invalid screenIsValue state');
    const sceneId = ctx.entity.kind === 'scenes' ? ctx.entity.id : ctx.project.theatre?.actors?.[ctx.entity.id]?.scene;
    if (!ctx.project.theatre?.scenes?.[sceneId]) throw new Error('Cannot determine current scene for screenIsValue');
    const id = ctx.add('check_screen', { is_stay:node.state }, { shadows:{ screen:`<shadow type="get_sensing_current_scene" id="${randomUUID()}"><field name="scene">${ctx.escapeXml(sceneId)}</field></shadow>` } });
    ctx.expression(node.scene, id, 'screen', ctx.scope);
    return id;
  }
  if (node.type === 'sensingScene') {
    if (!ctx.project.theatre?.scenes?.[node.sceneId]) throw new Error('Invalid sensing scene');
    return ctx.add('get_sensing_current_scene', { scene: node.sceneId }, { is_shadow:true });
  }
  if (['distanceTo','actorHidden'].includes(node.type)) {
    const special = node.type === 'distanceTo' ? '__mouse' : '__self';
    if (!validActorTarget(node.target, special, ctx)) throw new Error(`Invalid ${node.type} target`);
    return ctx.add(node.type === 'distanceTo' ? 'self_distance_to' : 'check_hidden', { [node.type === 'distanceTo' ? 'sprite' : 'actor']: node.target });
  }
  if (Object.hasOwn(cloudSpecs, node.type) && !cloudSpecs[node.type].statement) return compileCloud(node, ctx);
  if (!Object.hasOwn(specs, node.type)) return;
  const spec = specs[node.type];
  if (spec.field && !spec.values.includes(node.option)) throw new Error(`Invalid ${node.type} option ${node.option}`);
  const fields = spec.field ? { [spec.field]: node.option } : {};
  const shadows = Object.fromEntries(spec.inputs.map(([key, name, kind]) => {
    if (kind === 'boolean' && !isBooleanNode(node[key])) throw new Error(`${node.type} requires a boolean expression`);
    if (kind === 'list') {
      if (node[key]?.type !== 'list') throw new Error(`${node.type} requires a list reference`);
      const id = ctx.resolveVariable(node[key]);
      if (ctx.project.variables[id]?.type !== 'list') throw new Error(`${node.type} requires a list reference`);
      return [name, `<shadow type="lists_get" id="${randomUUID()}"><field name="VAR">${ctx.escapeXml(id)}</field></shadow>`];
    }
    return [name, kind === 'number' ? ctx.numberShadow() : kind === 'boolean' ? '<empty type="logic_empty"/>' : `<shadow type="text" id="${randomUUID()}"><field name="TEXT"/></shadow>`];
  }));
  const id = ctx.add(spec.block, fields, { shadows });
  for (const [key, name] of spec.inputs) {
    if (!node[key] || typeof node[key] !== 'object') throw new Error(`${node.type} requires ${key}`);
    ctx.expression(node[key], id, name, ctx.scope);
  }
  return id;
}

function decompileExpression(id, ctx) {
  if (ctx.block.type === 'text_select_changeable') {
    const b=ctx.block, match=/^<mutation items="([12])"\s*\/>$/.exec(b.mutation || ''), count=match && Number(match[1]);
    const names=count ? ['STRING',...Array.from({length:count},(_,i)=>`NUM${i}`)] : [], kids=ctx.children(id);
    if (!count || Object.keys(b.fields || {}).length || b.is_output !== null || Object.keys(b.shadows || {}).some(k=>!names.includes(k)) || kids.length!==names.length || kids.some(c=>c.type!=='input' || c.input_type!=='value' || !names.includes(c.input_name)) || new Set(kids.map(c=>c.input_name)).size!==names.length) ctx.failBlock(id,'invalid variable text selection');
    return { type:'textChars', text:ctx.expression(ctx.input(id,'STRING','value'),ctx.scope), indices:Array.from({length:count},(_,i)=>ctx.expression(ctx.input(id,`NUM${i}`,'value'),ctx.scope)) };
  }
  if (ctx.block.type === 'get_sensing_current_scene') {
    const b=ctx.block;
    if (!b.is_shadow || Object.keys(b.fields || {}).length !== 1 || !ctx.project.theatre?.scenes?.[b.fields.scene] || (b.mutation || '') !== '' || Object.keys(b.shadows || {}).length || b.is_output !== null || ctx.children(id).length) ctx.failBlock(id, 'invalid sensing scene');
    return { type:'sensingScene', sceneId:b.fields.scene };
  }
  if (ctx.block.type === 'check_screen') {
    const b=ctx.block, children=ctx.children(id);
    if (Object.keys(b.fields || {}).length !== 1 || !['true','false'].includes(b.fields.is_stay) || (b.mutation || '') !== '' || b.is_output !== null || Object.keys(b.shadows || {}).some(k=>k!=='screen') || children.length !== 1 || children[0].type !== 'input' || children[0].input_type !== 'value' || children[0].input_name !== 'screen') ctx.failBlock(id, 'invalid screen check');
    const scene=ctx.expression(ctx.input(id,'screen','value'),ctx.scope);
    if (scene.type === 'sensingScene') return { type:'screenIs', sceneId:scene.sceneId, state:b.fields.is_stay };
    return { type:'screenIsValue', scene, state:b.fields.is_stay };
  }
  if (['self_distance_to','check_hidden'].includes(ctx.block.type)) {
    const b=ctx.block, type=b.type === 'self_distance_to' ? 'distanceTo' : 'actorHidden', key=type === 'distanceTo' ? 'sprite' : 'actor', special=type === 'distanceTo' ? '__mouse' : '__self';
    if (Object.keys(b.fields || {}).length !== 1 || !validActorTarget(b.fields[key], special, ctx) || (b.mutation || '') !== '' || b.is_output !== null || Object.keys(b.shadows || {}).length || ctx.children(id).length) ctx.failBlock(id, `invalid ${b.type} schema`);
    return { type, target: b.fields[key] };
  }
  if (cloudBlocks.has(ctx.block.type) && !cloudBlocks.get(ctx.block.type)[1].statement) return decompileCloud(id, ctx);
  const block = ctx.block, pair = byBlock.get(block.type);
  if (!pair) return;
  const [type, spec] = pair, fields = block.fields || {}, allowed = spec.inputs.map(([, name]) => name);
  const inputs = ctx.children(id);
  if (Object.keys(fields).length !== (spec.field ? 1 : 0) || (spec.field && !spec.values.includes(fields[spec.field])) || (block.mutation || '') !== '' || block.is_output !== null || Object.keys(block.shadows || {}).some(name => !allowed.includes(name)) || inputs.length !== spec.inputs.length || inputs.some(c => c.type !== 'input' || c.input_type !== 'value' || !allowed.includes(c.input_name)) || new Set(inputs.map(c => c.input_name)).size !== allowed.length) ctx.failBlock(id, `invalid ${block.type} schema`);
  const result = { type };
  if (spec.field) result.option = fields[spec.field];
  for (const [key, name, kind] of spec.inputs) {
    result[key] = ctx.expression(ctx.input(id, name, 'value'), ctx.scope);
    if (kind === 'list' && result[key].type !== 'list') ctx.failBlock(id, 'expected list reference');
    if (kind === 'boolean' && !isBooleanNode(result[key])) ctx.failBlock(id, 'expected boolean expression');
  }
  return result;
}

function parseCloud(name, args, ctx, node) {
  const spec = cloudSpecs[name], first = args[0];
  if (args.length !== spec.inputs.length + 1 || first?.type !== 'Literal' || typeof first.value !== 'string' || ctx.project.cloud_variables?.[first.value]?.type !== 'public_list') ctx.fail(node, `${name} requires a public cloud list ID and ${spec.inputs.length} value arguments`);
  const result = { type: name, id: first.value };
  spec.inputs.forEach(([key], i) => { result[key] = ctx.expression(args[i + 1], ctx.scope); });
  return result;
}
function compileCloud(node, ctx) {
  const spec = cloudSpecs[node.type];
  if (ctx.project.cloud_variables?.[node.id]?.type !== 'public_list') throw new Error(`${node.type} requires a public cloud list ID`);
  if (node.mode !== undefined && (!spec.indexed || node.mode !== 'last')) throw new Error(`Invalid ${node.type} mode`);
  const inputs = node.mode === 'last' ? spec.inputs.filter(([,name])=>name !== 'INDEX') : spec.inputs;
  const fields = { VAR: node.id, ...(spec.indexed ? { TYPE: node.mode === 'last' ? 'last' : 'nth' } : {}) };
  const shadows = Object.fromEntries(inputs.map(([, name]) => [name, ctx.numberShadow()]));
  const id = ctx.add(spec.block, fields, { shadows });
  for (const [key, name] of inputs) {
    if (!node[key] || typeof node[key] !== 'object') throw new Error(`${node.type} requires ${key}`);
    ctx.expression(node[key], id, name, ctx.scope);
  }
  return id;
}
function decompileCloud(id, ctx) {
  const block = ctx.block, [type,spec] = cloudBlocks.get(block.type), fields = block.fields || {}, inputsSpec = spec.indexed && fields.TYPE === 'last' ? spec.inputs.filter(([,name])=>name !== 'INDEX') : spec.inputs, allowed = inputsSpec.map(([,name]) => name);
  const inputs = ctx.children(id).filter(c => c.type === 'input');
  if (ctx.project.cloud_variables?.[fields.VAR]?.type !== 'public_list' || Object.keys(fields).length !== (spec.indexed ? 2 : 1) || (spec.indexed && !['nth','last'].includes(fields.TYPE)) || (block.mutation || '') !== '' || block.is_output !== null || Object.keys(block.shadows || {}).some(name => !allowed.includes(name)) || inputs.length !== allowed.length || inputs.some(c => c.input_type !== 'value' || !allowed.includes(c.input_name)) || new Set(inputs.map(c => c.input_name)).size !== allowed.length) ctx.failBlock(id, `invalid ${block.type} schema`);
  const result = { type, id: fields.VAR, ...(spec.indexed && fields.TYPE === 'last' ? {mode:'last'} : {}) };
  for (const [key,name] of inputsSpec) result[key] = ctx.expression(ctx.input(id, name, 'value'), ctx.scope);
  return result;
}

function parseStatement(name, args, ctx) {
  if (['showLegacyVar','hideLegacyVar'].includes(name)) {
    const id=args[0]?.type==='Literal'&&args[0].value, variable=ctx.project.variables?.[id];
    if(args.length!==1||typeof id!=='string'||!variable||variable.type==='list'||(!variable.is_global&&variable.current_entity!==ctx.entityId))ctx.fail(ctx.node,`${name} requires an accessible scalar variable ID`);
    return {type:name,name:variable.name,variableId:id};
  }
  if (name === 'replaceListLast') {
    if (args.length !== 2) ctx.fail(ctx.node, 'replaceListLast requires list and value');
    const list=ctx.expression(args[0],ctx.scope);
    if (list.type !== 'list') ctx.fail(args[0], 'replaceListLast requires listRef(ID)');
    return {type:'replaceListItem', list, mode:'last', value:ctx.expression(args[1],ctx.scope)};
  }
  if (name === 'replaceCloudLast') {
    if (args.length !== 2 || args[0].type !== 'Literal' || ctx.project.cloud_variables?.[args[0].value]?.type !== 'public_list') ctx.fail(ctx.node, 'replaceCloudLast requires a public cloud list ID and value');
    return {type:'replaceCloudItem', id:args[0].value, mode:'last', value:ctx.expression(args[1],ctx.scope)};
  }
  if (['changeCloud', 'showCloudVariable', 'hideCloudVariable'].includes(name)) {
    const expected = name === 'changeCloud' ? 3 : 1, first = args[0];
    if (args.length !== expected || first?.type !== 'Literal' || typeof first.value !== 'string' || !['private','public'].includes(ctx.project.cloud_variables?.[first.value]?.type)) ctx.fail(ctx.node, `${name} requires an existing scalar cloud ID`);
    if (name !== 'changeCloud') return { type: name, id: first.value };
    if (args[1].type !== 'Literal' || !['increase','decrease'].includes(args[1].value)) ctx.fail(args[1], 'changeCloud requires increase or decrease');
    return { type: name, id: first.value, method: args[1].value, value: ctx.expression(args[2], ctx.scope) };
  }
  if (Object.hasOwn(cloudSpecs, name) && cloudSpecs[name].statement) return parseCloud(name, args, ctx, ctx.node);
  if (['replaceListItem', 'copyList', 'showList', 'hideList'].includes(name)) {
    const expected = name === 'replaceListItem' ? 3 : name === 'copyList' ? 2 : 1;
    if (args.length !== expected) ctx.fail(ctx.node, `${name} expects ${expected} arguments`);
    const list = ctx.expression(args[0], ctx.scope);
    if (list.type !== 'list') ctx.fail(args[0], `${name} requires listRef(ID)`);
    if (name === 'replaceListItem') return { type: name, list, index: ctx.expression(args[1], ctx.scope), value: ctx.expression(args[2], ctx.scope) };
    if (name === 'copyList') {
      const source = ctx.expression(args[1], ctx.scope);
      if (source.type !== 'list') ctx.fail(args[1], 'copyList requires listRef(ID) for both lists');
      return { type: name, list, source };
    }
    return { type: name, list };
  }
  if (!Object.hasOwn(actions, name)) return;
  const spec = actions[name];
  if (args.length !== 1 || args[0].type !== 'Literal' || !spec.values.includes(args[0].value)) ctx.fail(args[0] || ctx.node, `Invalid ${name} option; expected ${spec.values.join(', ')}`);
  return { type: name, option: args[0].value };
}
function compileStatement(node, ctx) {
  if (['showLegacyVar','hideLegacyVar'].includes(node.type)) {
    const id=ctx.resolveVariable(node);
    if(ctx.project.variables[id]?.type==='list')throw new Error(`${node.type} requires a scalar variable`);
    return ctx.add(node.type==='showLegacyVar'?'show_variable':'hide_variable',{valname:id});
  }
  if (['changeCloud', 'showCloudVariable', 'hideCloudVariable'].includes(node.type)) {
    if (!['private','public'].includes(ctx.project.cloud_variables?.[node.id]?.type)) throw new Error(`${node.type} requires a scalar cloud ID`);
    if (node.type !== 'changeCloud') return ctx.add('show_hide_cloud_variable', { FUNC: node.type === 'showCloudVariable' ? 'show' : 'hide', VAR: node.id });
    if (!['increase','decrease'].includes(node.method)) throw new Error('Invalid cloud change method');
    const id = ctx.add('change_cloud_variable', { valname: node.id, method: node.method }, { shadows: { n: ctx.numberShadow() } });
    ctx.expression(node.value, id, 'n', ctx.scope);
    return id;
  }
  if (Object.hasOwn(cloudSpecs, node.type) && cloudSpecs[node.type].statement) return compileCloud(node, ctx);
  if (['replaceListItem', 'copyList', 'showList', 'hideList'].includes(node.type)) {
    const listId = ref => {
      if (ref?.type !== 'list') throw new Error(`${node.type} requires a list reference`);
      const id = ctx.resolveVariable(ref);
      if (ctx.project.variables[id]?.type !== 'list') throw new Error(`${node.type} requires a list`);
      return id;
    };
    const shadow = ref => `<shadow type="lists_get" id="${randomUUID()}"><field name="VAR">${ctx.escapeXml(listId(ref))}</field></shadow>`;
    if (node.type === 'showList' || node.type === 'hideList') return ctx.add('show_hide_list', { FUNC: node.type === 'showList' ? 'show' : 'hide', VAR: listId(node.list) });
    if (node.type === 'copyList') {
      const id = ctx.add('lists_copy', {}, { shadows: { TARGET: shadow(node.list), VALUE: shadow(node.source) } });
      ctx.expression(node.list, id, 'TARGET', ctx.scope);
      ctx.expression(node.source, id, 'VALUE', ctx.scope);
      return id;
    }
    if (node.mode !== undefined && node.mode !== 'last') throw new Error('Invalid list replace mode');
    const id = ctx.add('lists_replace', { TYPE: node.mode === 'last' ? 'last' : 'first' }, { shadows: { VAR: shadow(node.list), ...(node.mode === 'last' ? {} : {INDEX:ctx.numberShadow()}), VALUE:ctx.numberShadow() } });
    ctx.expression(node.list, id, 'VAR', ctx.scope);
    if (node.mode !== 'last') ctx.expression(node.index, id, 'INDEX', ctx.scope);
    ctx.expression(node.value, id, 'VALUE', ctx.scope);
    return id;
  }
  if (!Object.hasOwn(actions, node.type)) return;
  const spec = actions[node.type];
  if (!spec.values.includes(node.option)) throw new Error(`Invalid ${node.type} option ${node.option}`);
  return ctx.add(spec.block, { [spec.field]: node.option });
}
function decompileStatement(id, ctx) {
  if (['show_variable','hide_variable'].includes(ctx.block.type)) {
    const b=ctx.block, variableId=b.fields?.valname, variable=ctx.project.variables?.[variableId];
    if(Object.keys(b.fields||{}).length!==1||!variable||variable.type==='list'||(!variable.is_global&&variable.current_entity!==ctx.entityId)||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).length||ctx.children(id).some(c=>c.type==='input'))ctx.failBlock(id,'invalid legacy variable visibility');
    return {type:b.type==='show_variable'?'showLegacyVar':'hideLegacyVar',name:variable.name,variableId};
  }
  if (['change_cloud_variable','show_hide_cloud_variable'].includes(ctx.block.type)) {
    const b = ctx.block, f = b.fields || {}, variableId = b.type === 'change_cloud_variable' ? f.valname : f.VAR;
    const inputs = ctx.children(id).filter(c => c.type === 'input');
    if (!['private','public'].includes(ctx.project.cloud_variables?.[variableId]?.type) || Object.keys(f).length !== 2 || (b.mutation || '') !== '' || b.is_output !== null) ctx.failBlock(id, 'invalid cloud variable schema');
    if (b.type === 'show_hide_cloud_variable') {
      if (!['show','hide'].includes(f.FUNC) || inputs.length || Object.keys(b.shadows || {}).length) ctx.failBlock(id, 'invalid cloud visibility');
      return { type: f.FUNC === 'show' ? 'showCloudVariable' : 'hideCloudVariable', id: variableId };
    }
    if (!['increase','decrease'].includes(f.method) || inputs.length !== 1 || inputs[0].input_name !== 'n' || inputs[0].input_type !== 'value' || Object.keys(b.shadows || {}).some(k => k !== 'n')) ctx.failBlock(id, 'invalid cloud change');
    return { type: 'changeCloud', id: variableId, method: f.method, value: ctx.expression(ctx.input(id, 'n', 'value'), ctx.scope) };
  }
  if (cloudBlocks.has(ctx.block.type) && cloudBlocks.get(ctx.block.type)[1].statement) return decompileCloud(id, ctx);
  if (['show_hide_list', 'lists_copy', 'lists_replace'].includes(ctx.block.type)) {
    const b = ctx.block, kids = ctx.children(id).filter(c => c.type === 'input');
    const fields = b.fields || {}, shadows = b.shadows || {};
    const allowed = b.type === 'lists_copy' ? ['TARGET', 'VALUE'] : b.type === 'lists_replace' ? (fields.TYPE === 'last' ? ['VAR', 'VALUE'] : ['VAR', 'INDEX', 'VALUE']) : [];
    if ((b.mutation || '') !== '' || b.is_output !== null || kids.length !== allowed.length || kids.some(c => c.input_type !== 'value' || !allowed.includes(c.input_name)) || new Set(kids.map(c => c.input_name)).size !== allowed.length || Object.keys(shadows).some(k => !allowed.includes(k))) ctx.failBlock(id, `invalid ${b.type} schema`);
    if (b.type === 'show_hide_list') {
      if (Object.keys(fields).length !== 2 || !['show', 'hide'].includes(fields.FUNC) || !ctx.project.variables?.[fields.VAR] || (!ctx.project.variables[fields.VAR].is_global && ctx.project.variables[fields.VAR].current_entity !== ctx.entityId) || ctx.project.variables[fields.VAR].type !== 'list') ctx.failBlock(id, 'invalid list visibility');
      const variable = ctx.project.variables[fields.VAR];
      const ambiguous = Object.values(ctx.project.variables).filter(v => v.is_global && v.name === variable.name).length > 1;
      return { type: fields.FUNC === 'show' ? 'showList' : 'hideList', list: { type: 'list', name: variable.name, ...(!variable.is_global || ambiguous ? { variableId:fields.VAR } : {}) } };
    }
    if (b.type === 'lists_copy' && Object.keys(fields).length) ctx.failBlock(id, 'invalid list copy fields');
    if (b.type === 'lists_replace' && (Object.keys(fields).length !== 1 || !['first','last'].includes(fields.TYPE))) ctx.failBlock(id, 'unsupported list replacement mode');
    const readList = input => {
      const list = ctx.expression(ctx.input(id, input, 'value'), ctx.scope);
      if (list.type !== 'list') ctx.failBlock(id, 'expected list reference');
      return list;
    };
    if (b.type === 'lists_copy') return { type: 'copyList', list: readList('TARGET'), source: readList('VALUE') };
    return { type:'replaceListItem', list:readList('VAR'), ...(fields.TYPE === 'last' ? {mode:'last'} : {index:ctx.expression(ctx.input(id,'INDEX','value'),ctx.scope)}), value:ctx.expression(ctx.input(id,'VALUE','value'),ctx.scope) };
  }
  const block = ctx.block, pair = actionBlocks.get(block.type);
  if (!pair) return;
  const [type, spec] = pair, fields = block.fields || {};
  if (Object.keys(fields).length !== 1 || !spec.values.includes(fields[spec.field]) || (block.mutation || '') !== '' || block.is_output !== null || Object.keys(block.shadows || {}).length || ctx.children(id).some(c => c.type === 'input')) ctx.failBlock(id, `invalid ${block.type} schema`);
  return { type, option: fields[spec.field] };
}

module.exports = { reserved, booleanTypes, parseExpression, compileExpression, decompileExpression, parseStatement, compileStatement, decompileStatement, specs, actions };

