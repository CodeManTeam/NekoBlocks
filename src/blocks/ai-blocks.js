'use strict';

// QR scanning blocks as defined by the local Kitten4 editor. Runtime access to
// a camera and the recognition service is independent of block serialization.
const STATEMENTS = {
  scanQRCode: { block: 'turn_on_the_camera', fields: { scan_type: 'qr_code' } },
  scanQRCodeLegacy: { block: 'turn_on_the_qrcode_camera', fields: {} },
  showQRCodeResult: { block: 'display_recognition_result', fields: {} },
  aiRunGame: { block: 'auto_player_run_game_ai', fields: {} },
  aiActorDie: { block: 'auto_player_actor_die', fields: {} },
  aiMakeDecision: { block: 'auto_player_make_decision', fields: {} },
};
const EXPRESSIONS = { qrCodeResult: 'get_recognition_result', aiActorIsDead: 'auto_player_actor_is_dead', mlResult: 'ml_result', mlProbability: 'ml_probability' };
const booleanTypes = ['aiActorIsDead'];
const forbiddenInWarp = ['scanQRCode', 'scanQRCodeLegacy', 'showQRCodeResult'];
const reserved = [...Object.keys(STATEMENTS), ...Object.keys(EXPRESSIONS), 'aiSetFeatures', 'aiRecordScoreAndDelete', 'onAIReady', 'mlTrain', 'aiUseModelSupervised', 'aiUseModelUnsupervised', 'aiTrainAndRestart', 'aiInitModel', 'aiLabPredict', 'aiLabConfidence', 'aiLabClassify', 'aiLabAddData', 'mlInputLists', 'mlOutputList', 'aiSetActions', 'aiRecordFeaturesForAction', 'mlSetLayers', 'mlPredict', 'mlMatrixSlice', 'procedureName'];
const terminalTypes = ['aiRecordScoreAndDelete', 'aiTrainAndRestart'];
const statementByBlock = Object.fromEntries(Object.entries(STATEMENTS).map(([name, spec]) => [spec.block, [name, spec]]));
const expressionByBlock = Object.fromEntries(Object.entries(EXPRESSIONS).map(([name, block]) => [block, name]));

const MODEL_ACTIONS = {
  mlTrain: { block: 'ml_train', field: 'name' },
  aiUseModelSupervised: { block: 'auto_player_use_model_supervised', field: 'model_name' },
  aiUseModelUnsupervised: { block: 'auto_player_use_model_unsupervised', field: 'model_name', option: 'actor_num', options: ['5', '10', '20', '50', '100'] },
  aiTrainAndRestart: { block: 'auto_player_train_save_restart', field: 'model_name', option: 'algorithm_name', options: ['evolution', 'backPropagation'] },
};
const modelActionsByBlock = Object.fromEntries(Object.entries(MODEL_ACTIONS).map(([name, spec]) => [spec.block, [name, spec]]));
function hasModel(project, id) {
  return typeof id === 'string' && Object.values(project.models || {}).some(model => model && model.id === id);
}
const LAB_EXPRESSIONS = { aiLabPredict: 'ai_lab_predict_classification', aiLabConfidence: 'ai_lab_predict_confidence', aiLabClassify: 'ai_lab_classify' };
const labTypesByBlock = Object.fromEntries([...Object.entries(LAB_EXPRESSIONS), ['aiLabAddData', 'ai_lab_add_data']].map(([type, block]) => [block, type]));
function labModel(project, id) {
  const state = project.ai_lab?.[id]?.model_state;
  if (!state || state.id !== id || typeof state.model_name !== 'string' || !state.model_name || !Array.isArray(state.features) || !state.features.length || state.features.length > 100 || !Array.isArray(state.classifications) || !state.classifications.length || [...state.features, ...state.classifications].some(x => typeof x !== 'string' || !x || x.includes(','))) return null;
  return state;
}
function parseLab(type, args, ctx) {
  const hasClass = ['aiLabClassify', 'aiLabAddData'].includes(type);
  const usesValues = type !== 'aiLabClassify';
  const id = args[0]?.type === 'Literal' ? args[0].value : null;
  const model = labModel(ctx.project, id);
  const className = hasClass && args[1]?.type === 'Literal' ? args[1].value : undefined;
  const start = hasClass ? 2 : 1;
  if (!model || (hasClass && !model.classifications.includes(className)) || args.length !== start + (usesValues ? model.features.length : 0)) ctx.fail(ctx.node, `${type} requires an existing AI Lab model, valid class and matching feature count`);
  return { type, modelId: id, ...(hasClass ? { className } : {}), ...(usesValues ? { values: args.slice(start).map(arg => ctx.expression(arg, ctx.scope)) } : {}) };
}
function compileLab(node, ctx) {
  const model = labModel(ctx.project, node.modelId);
  const hasClass = ['aiLabClassify', 'aiLabAddData'].includes(node.type);
  const usesValues = node.type !== 'aiLabClassify';
  if (!model || (hasClass && !model.classifications.includes(node.className)) || (usesValues && (!Array.isArray(node.values) || node.values.length !== model.features.length))) throw new Error(`Invalid ${node.type} model, class or features`);
  if (!ctx.project.toolbox || typeof ctx.project.toolbox !== 'object' || Array.isArray(ctx.project.toolbox)) throw new Error('Template toolbox metadata is required for AI Lab');
  ctx.project.toolbox.ai_lab = true;
  const attrs = { ...(hasClass ? { class_name: model.classifications.join(',') } : {}), ...(usesValues ? { feature_name: model.features.join(',') } : {}), model_name: model.model_name, id_: node.modelId };
  const mutation = `<mutation ${Object.entries(attrs).map(([key, value]) => `${key}="${ctx.escapeXml(value)}"`).join(' ')}/>`;
  const fields = { MODEL: model.model_name, ...(hasClass ? { CLASS: node.className } : {}) };
  const shadows = usesValues ? Object.fromEntries(node.values.map((_, i) => [`LAYER${i}`, ctx.numberShadow()])) : {};
  const id = ctx.add(node.type === 'aiLabAddData' ? 'ai_lab_add_data' : LAB_EXPRESSIONS[node.type], fields, { mutation, shadows });
  if (usesValues) node.values.forEach((value, i) => ctx.expression(value, id, `LAYER${i}`, ctx.scope));
  return id;
}
function readMutation(text) {
  const { unescapeXml } = require('../shared/xml-values');
  const match = /^<mutation\s+([^<>]*?)(?:\s*\/>|\s*><\/mutation>)$/.exec(text || '');
  if (!match) return null;
  const attrs = {};
  const token = /\s*([a-z_]+)="([^"]*)"/gy;
  let pos = 0, m;
  try {
    while (pos < match[1].length) { token.lastIndex = pos; m = token.exec(match[1]); if (!m || Object.hasOwn(attrs, m[1])) return null; attrs[m[1]] = unescapeXml(m[2]); pos = token.lastIndex; }
  } catch { return null; }
  return attrs;
}
function decompileLab(id, ctx, type) {
  const block = ctx.block, attrs = readMutation(block.mutation);
  const model = attrs && labModel(ctx.project, attrs.id_);
  const hasClass = ['aiLabClassify', 'aiLabAddData'].includes(type);
  const usesValues = type !== 'aiLabClassify';
  const expectedAttrs = model && { ...(hasClass ? { class_name: model.classifications.join(',') } : {}), ...(usesValues ? { feature_name: model.features.join(',') } : {}), model_name: model.model_name, id_: attrs.id_ };
  const fields = block.fields || {};
  const names = usesValues && model ? model.features.map((_, i) => `LAYER${i}`) : [];
  const inputs = ctx.children(id).filter(child => child.type === 'input');
  if (!model || Object.keys(attrs).length !== Object.keys(expectedAttrs).length || Object.entries(expectedAttrs).some(([key, value]) => attrs[key] !== value) || Object.keys(fields).length !== (hasClass ? 2 : 1) || fields.MODEL !== model.model_name || (hasClass && !model.classifications.includes(fields.CLASS)) || block.is_output !== null || Object.keys(block.shadows || {}).some(name => !names.includes(name)) || inputs.length !== names.length || (type !== 'aiLabAddData' && ctx.children(id).some(child => child.type !== 'input'))) ctx.failBlock(id, 'invalid AI Lab model, metadata or block schema');
  return { type, modelId: attrs.id_, ...(hasClass ? { className: fields.CLASS } : {}), ...(usesValues ? { values: names.map(name => ctx.expression(ctx.input(id, name, 'value'), ctx.scope)) } : {}) };
}
function hasNoArgAction(name, signatures) {
  if (name === 'auto_player_no_action') return true;
  const value = signatures?.get(name);
  return !!value && (Array.isArray(value) ? value.length === 0 : Array.isArray(value.params) && value.params.length === 0);
}
function noArgActionInBlocks(name, blocks) {
  if (name === 'auto_player_no_action') return true;
  const defs = Object.values(blocks || {}).filter(block => block.type === 'procedures_2_defnoreturn' && block.fields?.NAME === name);
  return defs.length === 1 && /^<mutation\s*(?:\/>|>\s*<\/mutation>)$/.test(defs[0].mutation || '');
}
function parseExpression(node, ctx) {
  if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 'procedureName') {
    const arg = node.arguments[0];
    if (node.arguments.length !== 1 || arg.type !== 'Literal' || typeof arg.value !== 'string' || !ctx.functions?.has(arg.value)) ctx.fail(node, 'procedureName requires an existing local function name');
    return { type: 'procedureName', name: arg.value };
  }
  if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 'mlMatrixSlice') {
    const args = node.arguments, matrix = args[0]?.type === 'Literal' ? args[0].value : null, dir = args[1]?.type === 'Literal' ? args[1].value : null;
    if (args.length !== 3 || !Object.values(ctx.project.matrix || {}).some(m => m && m.id === matrix) || !['row', 'column'].includes(dir)) ctx.fail(node, 'mlMatrixSlice requires an existing matrix ID, row or column and an index');
    return { type: 'mlMatrixSlice', matrixId: matrix, direction: dir, index: ctx.expression(args[2], ctx.scope) };
  }
  if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && Object.hasOwn(LAB_EXPRESSIONS, node.callee.name)) return parseLab(node.callee.name, node.arguments, { ...ctx, node });
  if (node.type !== 'CallExpression' || node.callee.type !== 'Identifier' || !Object.hasOwn(EXPRESSIONS, node.callee.name)) return;
  if (node.arguments.length !== 0 || node.optional) ctx.fail(node, `${node.callee.name} requires no arguments`);
  return { type: node.callee.name };
}
function parseStatement(name, args, ctx) {
  if (name === 'mlSetLayers' || name === 'mlPredict') {
    if (args.length < 2 || args.length > 5 || args[0].type !== 'Literal' || !hasModel(ctx.project, args[0].value)) ctx.fail(ctx.node, `${name} requires an existing model and 1 to 4 values`);
    return { type: name, modelId: args[0].value, values: args.slice(1).map(arg => ctx.expression(arg, ctx.scope)) };
  }
  if (name === 'aiSetActions' || name === 'aiRecordFeaturesForAction') {
    if (args.length < 1 || args.length > (name === 'aiSetActions' ? 5 : 1) || args.some(arg => arg.type !== 'Literal' || typeof arg.value !== 'string' || !hasNoArgAction(arg.value, ctx.functions))) ctx.fail(ctx.node, `${name} requires existing no-argument function names or auto_player_no_action`);
    return { type: name, actions: args.map(arg => arg.value) };
  }
  if (name === 'mlInputLists' || name === 'mlOutputList') {
    if (args.length < 1 || args.length > (name === 'mlInputLists' ? 4 : 1)) ctx.fail(ctx.node, `${name} requires existing list IDs`);
    const lists = args.map(arg => {
      if (arg.type !== 'Literal' || typeof arg.value !== 'string') {
        const value = ctx.expression(arg, ctx.scope);
        if (!['mlMatrixSlice', 'mlProbability'].includes(value.type)) ctx.fail(arg, 'Expected a global list ID or array-valued expression');
        return value;
      }
      const v = ctx.project.variables?.[arg.value];
      if (!v || !v.is_global || v.type !== 'list') ctx.fail(arg, 'Expected a global list ID');
      const ambiguous = Object.values(ctx.project.variables || {}).filter(item => item?.is_global && item.name === v.name).length > 1;
      return { type: 'list', name: v.name, ...(ambiguous ? { variableId: arg.value } : {}) };
    });
    return { type: name, lists };
  }
  if (name === 'aiLabAddData') return parseLab(name, args, ctx);
  if (name === 'aiInitModel') {
    if (args.length < 4 || args.length > 7 || args[0].type !== 'Literal' || !hasModel(ctx.project, args[0].value)) ctx.fail(ctx.node, 'aiInitModel requires an existing model ID, input/output counts and 1 to 4 layers');
    return { type: name, modelId: args[0].value, input: ctx.expression(args[1], ctx.scope), output: ctx.expression(args[2], ctx.scope), layers: args.slice(3).map(arg => ctx.expression(arg, ctx.scope)) };
  }
  if (Object.hasOwn(MODEL_ACTIONS, name)) {
    const spec = MODEL_ACTIONS[name];
    if (args.length !== (spec.option ? 2 : 1) || args.some(arg => arg.type !== 'Literal') || !hasModel(ctx.project, args[0]?.value) || (spec.option && !spec.options.includes(args[1]?.value))) ctx.fail(ctx.node, `${name} requires an existing model ID and a valid option`);
    return { type: name, modelId: args[0].value, ...(spec.option ? { option: args[1].value } : {}) };
  }
  if (name === 'aiRecordScoreAndDelete') {
    const id = args.length === 1 && args[0].type === 'Literal' && typeof args[0].value === 'string' ? args[0].value : null;
    const variable = id && ctx.project.variables?.[id];
    if (!variable || variable.type === 'list' || (!variable.is_global && variable.current_entity !== ctx.entityId)) ctx.fail(ctx.node, 'aiRecordScoreAndDelete requires an accessible scalar variable ID');
    const ambiguous = variable.is_global && Object.values(ctx.project.variables || {}).filter(item => item?.is_global && item.name === variable.name).length > 1;
    return { type: name, name: variable.name, ...(!variable.is_global || ambiguous ? { variableId: id } : {}) };
  }
  if (name === 'aiSetFeatures') {
    if (args.length < 1 || args.length > 5) ctx.fail(ctx.node, 'aiSetFeatures requires 1 to 5 feature values');
    return { type: name, values: args.map(arg => ctx.expression(arg, ctx.scope)) };
  }
  if (!Object.hasOwn(STATEMENTS, name)) return;
  if (args.length !== 0) ctx.fail(args[0], `${name} requires no arguments`);
  return { type: name };
}
function compileExpression(node, ctx) {
  if (node.type === 'procedureName') {
    if (typeof node.name !== 'string' || !ctx.signatures?.has(node.name)) throw new Error('procedureName requires an existing local function');
    return ctx.add('procedures_dropdown', { procedure_name: node.name });
  }
  if (node.type === 'mlMatrixSlice') {
    if (!Object.values(ctx.project.matrix || {}).some(m => m && m.id === node.matrixId) || !['row', 'column'].includes(node.direction) || !node.index) throw new Error('Invalid matrix reference or direction');
    if (!ctx.project.toolbox || typeof ctx.project.toolbox !== 'object' || Array.isArray(ctx.project.toolbox)) throw new Error('Template toolbox metadata is required for machine learning');
    ctx.project.toolbox.block_ai_classification = true;
    const id = ctx.add('get_excel', { file: node.matrixId, direction: node.direction }, { shadows: { index: ctx.numberShadow() } });
    ctx.expression(node.index, id, 'index', ctx.scope);
    return id;
  }
  if (Object.hasOwn(LAB_EXPRESSIONS, node.type)) return compileLab(node, ctx);
  if (!Object.hasOwn(EXPRESSIONS, node.type)) return;
  return ctx.add(EXPRESSIONS[node.type]);
}
function compileStatement(node, ctx) {
  if (node.type === 'mlSetLayers' || node.type === 'mlPredict') {
    if (!hasModel(ctx.project, node.modelId) || !Array.isArray(node.values) || node.values.length < 1 || node.values.length > 4) throw new Error(`Invalid ${node.type} arguments`);
    if (!ctx.project.toolbox || typeof ctx.project.toolbox !== 'object' || Array.isArray(ctx.project.toolbox)) throw new Error('Template toolbox metadata is required for machine learning');
    ctx.project.toolbox.block_ai_classification = true;
    const names = node.values.map((_, i) => `NUMBER${i}`);
    const shadows = Object.fromEntries(names.map(name => [name, ctx.numberShadow()]));
    const defaultValue = node.defaultValue === undefined ? 4 : node.defaultValue;
    if (node.type === 'mlSetLayers' && (!Number.isInteger(defaultValue) || defaultValue < 1 || defaultValue > 5)) throw new Error('Layer default value must be from 1 to 5');
    const extra = node.type === 'mlSetLayers' ? ` value="${defaultValue}"` : '';
    const id = ctx.add(node.type === 'mlSetLayers' ? 'set_layer' : 'ml_predict', { name: node.modelId }, { mutation: `<mutation items="${node.values.length}"${extra}/>`, shadows });
    node.values.forEach((value, i) => ctx.expression(value, id, names[i], ctx.scope));
    return id;
  }
  if (node.type === 'aiSetActions' || node.type === 'aiRecordFeaturesForAction') {
    const multiple = node.type === 'aiSetActions';
    if (!Array.isArray(node.actions) || node.actions.length < 1 || node.actions.length > (multiple ? 5 : 1) || node.actions.some(name => !hasNoArgAction(name, ctx.signatures))) throw new Error('AI actions require existing no-argument functions');
    if (multiple) return ctx.add('auto_player_set_action', Object.fromEntries(node.actions.map((name, i) => [`ACTION${i}`, name])), { mutation: `<mutation items="${node.actions.length}"/>` });
    return ctx.add('auto_player_record_features_for_action', { procedure_name: node.actions[0] });
  }
  if (node.type === 'mlInputLists' || node.type === 'mlOutputList') {
    const input = node.type === 'mlInputLists';
    if (!Array.isArray(node.lists) || node.lists.length < 1 || node.lists.length > (input ? 4 : 1)) throw new Error('Invalid machine learning list count');
    if (!ctx.project.toolbox || typeof ctx.project.toolbox !== 'object' || Array.isArray(ctx.project.toolbox)) throw new Error('Template toolbox metadata is required for machine learning');
    ctx.project.toolbox.block_ai_classification = true;
    const names = node.lists.map((_, i) => input ? `LIST${i}` : 'output');
    const shadows = Object.fromEntries(node.lists.map((value, i) => { if (value.type !== 'list') { if (!['mlMatrixSlice', 'mlProbability'].includes(value.type)) throw new Error('Expected array-valued expression'); return [names[i], `<shadow type="lists_get" id="${ctx.randomUUID()}"><field name="VAR"></field></shadow>`]; } const listId = ctx.resolveVariable(value); if (ctx.project.variables[listId].type !== 'list' || !ctx.project.variables[listId].is_global) throw new Error('Expected global list'); return [names[i], `<shadow type="lists_get" id="${ctx.randomUUID()}"><field name="VAR">${ctx.escapeXml(listId)}</field></shadow>`]; }));
    const id = ctx.add(input ? 'set_input_tensor' : 'set_output_tensor', {}, { ...(input ? { mutation: `<mutation items="${node.lists.length}"/>` } : {}), shadows });
    node.lists.forEach((list, i) => ctx.expression(list, id, names[i], ctx.scope));
    return id;
  }
  if (node.type === 'aiLabAddData') return compileLab(node, ctx);
  if (node.type === 'aiInitModel') {
    if (!hasModel(ctx.project, node.modelId) || !node.input || !node.output || !Array.isArray(node.layers) || node.layers.length < 1 || node.layers.length > 4) throw new Error('Invalid aiInitModel arguments');
    if (!ctx.project.toolbox || typeof ctx.project.toolbox !== 'object' || Array.isArray(ctx.project.toolbox)) throw new Error('Template toolbox metadata is required for model actions');
    ctx.project.toolbox.block_ai_game = true;
    const shadows = Object.fromEntries(['input', 'output', ...node.layers.map((_, i) => `LAYER${i}`)].map(name => [name, ctx.numberShadow()]));
    const id = ctx.add('auto_player_init_new_model', { model_name: node.modelId }, { mutation: `<mutation items="${node.layers.length}"/>`, shadows });
    ctx.expression(node.input, id, 'input', ctx.scope);
    ctx.expression(node.output, id, 'output', ctx.scope);
    node.layers.forEach((value, i) => ctx.expression(value, id, `LAYER${i}`, ctx.scope));
    return id;
  }
  if (Object.hasOwn(MODEL_ACTIONS, node.type)) {
    const spec = MODEL_ACTIONS[node.type];
    if (!hasModel(ctx.project, node.modelId) || (spec.option && !spec.options.includes(node.option))) throw new Error(`Invalid ${node.type} model or option`);
    if (!ctx.project.toolbox || typeof ctx.project.toolbox !== 'object' || Array.isArray(ctx.project.toolbox)) throw new Error('Template toolbox metadata is required for model actions');
    ctx.project.toolbox[node.type === 'mlTrain' ? 'block_ai_classification' : 'block_ai_game'] = true;
    return ctx.add(spec.block, { [spec.field]: node.modelId, ...(spec.option ? { [spec.option]: node.option } : {}) });
  }
  if (node.type === 'aiRecordScoreAndDelete') {
    const id = ctx.resolveVariable(node);
    if (ctx.project.variables?.[id]?.type === 'list') throw new Error('AI score must use a scalar variable');
    return ctx.add('auto_player_record_score_and_delete_actor', { val_name: id });
  }
  if (node.type === 'aiSetFeatures') {
    if (!Array.isArray(node.values) || node.values.length < 1 || node.values.length > 5) throw new Error('aiSetFeatures requires 1 to 5 feature values');
    const shadows = Object.fromEntries(node.values.map((_, i) => [`FEATURE${i}`, ctx.numberShadow()]));
    const id = ctx.add('auto_player_set_feature', {}, { mutation: `<mutation items="${node.values.length}"/>`, shadows });
    node.values.forEach((value, i) => ctx.expression(value, id, `FEATURE${i}`, ctx.scope));
    return id;
  }
  if (!Object.hasOwn(STATEMENTS, node.type)) return;
  const spec = STATEMENTS[node.type];
  return ctx.add(spec.block, { ...spec.fields });
}
function validLeaf(id, ctx, fields) {
  const block = ctx.block;
  const actual = block.fields || {};
  return Object.keys(actual).length === Object.keys(fields).length &&
    Object.entries(fields).every(([key, value]) => actual[key] === value) &&
    (block.mutation || '') === '' && Object.keys(block.shadows || {}).length === 0 &&
    block.is_output === null && !ctx.children(id).some(child => child.type === 'input');
}
function decompileExpression(id, ctx) {
  if (ctx.block.type === 'procedures_dropdown') {
    const fields = ctx.block.fields || {};
    const defs = Object.values(ctx.blocks || {}).filter(b => b.type === 'procedures_2_defnoreturn' && b.fields?.NAME === fields.procedure_name);
    if (!validLeaf(id, ctx, { procedure_name: fields.procedure_name }) || typeof fields.procedure_name !== 'string' || defs.length !== 1 || ctx.children(id).length) ctx.failBlock(id, 'invalid procedure dropdown reference');
    return { type: 'procedureName', name: fields.procedure_name };
  }
  if (ctx.block.type === 'get_excel') {
    const block = ctx.block, fields = block.fields || {};
    if (Object.keys(fields).length !== 2 || !Object.values(ctx.project.matrix || {}).some(m => m && m.id === fields.file) || !['row', 'column'].includes(fields.direction) || (block.mutation || '') !== '' || block.is_output !== null || Object.keys(block.shadows || {}).some(name => name !== 'index') || ctx.children(id).length !== 1) ctx.failBlock(id, 'invalid matrix slice block schema');
    return { type: 'mlMatrixSlice', matrixId: fields.file, direction: fields.direction, index: ctx.expression(ctx.input(id, 'index', 'value'), ctx.scope) };
  }
  if (Object.hasOwn(labTypesByBlock, ctx.block.type) && labTypesByBlock[ctx.block.type] !== 'aiLabAddData') return decompileLab(id, ctx, labTypesByBlock[ctx.block.type]);
  if (!Object.hasOwn(expressionByBlock, ctx.block.type)) return;
  const name = expressionByBlock[ctx.block.type];
  if (!validLeaf(id, ctx, {}) || ctx.children(id).length) ctx.failBlock(id, 'invalid AI or QR expression block schema');
  return { type: name };
}
function decompileStatement(id, ctx) {
  if (['set_layer', 'ml_predict'].includes(ctx.block.type)) {
    const block = ctx.block, attrs = readMutation(block.mutation);
    const count = attrs && /^[1-4]$/.test(attrs.items || '') ? Number(attrs.items) : 0;
    const keys = block.type === 'set_layer' ? ['items', 'value'] : ['items'];
    const names = Array.from({ length: count }, (_, i) => `NUMBER${i}`);
    if (!count || Object.keys(attrs).length !== keys.length || keys.some(key => !Object.hasOwn(attrs, key)) || (block.type === 'set_layer' && !/^[1-5]$/.test(attrs.value)) || Object.keys(block.fields || {}).length !== 1 || !hasModel(ctx.project, block.fields.name) || block.is_output !== null || Object.keys(block.shadows || {}).some(name => !names.includes(name)) || ctx.children(id).filter(child => child.type === 'input').length !== count) ctx.failBlock(id, 'invalid machine learning model inputs');
    return { type: block.type === 'set_layer' ? 'mlSetLayers' : 'mlPredict', modelId: block.fields.name, ...(block.type === 'set_layer' && attrs.value !== '4' ? { defaultValue: Number(attrs.value) } : {}), values: names.map(name => ctx.expression(ctx.input(id, name, 'value'), ctx.scope)) };
  }
  if (['auto_player_set_action', 'auto_player_record_features_for_action'].includes(ctx.block.type)) {
    const block = ctx.block, multiple = block.type === 'auto_player_set_action';
    const match = multiple && /^<mutation items="([1-5])"\s*(?:\/>|><\/mutation>)$/.exec(block.mutation || '');
    const count = multiple ? (match ? Number(match[1]) : 0) : ((block.mutation || '') === '' ? 1 : 0);
    const names = Array.from({ length: count }, (_, i) => multiple ? `ACTION${i}` : 'procedure_name');
    const actions = names.map(name => block.fields?.[name]);
    if (!count || Object.keys(block.fields || {}).length !== count || Object.keys(block.shadows || {}).length || block.is_output !== null || ctx.children(id).some(child => child.type === 'input') || actions.some(name => typeof name !== 'string' || !noArgActionInBlocks(name, ctx.blocks))) ctx.failBlock(id, 'invalid AI action references');
    return { type: multiple ? 'aiSetActions' : 'aiRecordFeaturesForAction', actions };
  }
  if (['set_input_tensor', 'set_output_tensor'].includes(ctx.block.type)) {
    const block = ctx.block, input = block.type === 'set_input_tensor';
    const match = input && /^<mutation items="([1-4])"\s*(?:\/>|><\/mutation>)$/.exec(block.mutation || '');
    const count = input ? (match ? Number(match[1]) : 0) : ((block.mutation || '') === '' ? 1 : 0);
    const names = Array.from({ length: count }, (_, i) => input ? `LIST${i}` : 'output');
    if (!count || Object.keys(block.fields || {}).length || block.is_output !== null || Object.keys(block.shadows || {}).some(name => !names.includes(name)) || ctx.children(id).filter(child => child.type === 'input').length !== count) ctx.failBlock(id, 'invalid machine learning list block schema');
    const lists = names.map(name => ctx.expression(ctx.input(id, name, 'value'), ctx.scope));
    if (lists.some(list => !['list', 'mlMatrixSlice', 'mlProbability'].includes(list.type))) ctx.failBlock(id, 'expected list or array-valued expressions');
    return { type: input ? 'mlInputLists' : 'mlOutputList', lists };
  }
  if (ctx.block.type === 'ai_lab_add_data') return decompileLab(id, ctx, 'aiLabAddData');
  if (ctx.block.type === 'auto_player_init_new_model') {
    const block = ctx.block;
    const match = /^<mutation items="([1-4])"\s*(?:\/>|><\/mutation>)$/.exec(block.mutation || '');
    const n = match ? Number(match[1]) : 0;
    const names = ['input', 'output', ...Array.from({ length: n }, (_, i) => `LAYER${i}`)];
    const inputs = ctx.children(id).filter(item => item.type === 'input');
    if (!n || Object.keys(block.fields || {}).length !== 1 || !hasModel(ctx.project, block.fields.model_name) || block.is_output !== null || Object.keys(block.shadows || {}).some(name => !names.includes(name)) || inputs.length !== names.length) ctx.failBlock(id, 'invalid AI model initializer schema');
    const read = name => ctx.expression(ctx.input(id, name, 'value'), ctx.scope);
    return { type: 'aiInitModel', modelId: block.fields.model_name, input: read('input'), output: read('output'), layers: Array.from({ length: n }, (_, i) => read(`LAYER${i}`)) };
  }
  if (Object.hasOwn(modelActionsByBlock, ctx.block.type)) {
    const [type, spec] = modelActionsByBlock[ctx.block.type];
    const fields = ctx.block.fields || {};
    const expected = { [spec.field]: fields[spec.field], ...(spec.option ? { [spec.option]: fields[spec.option] } : {}) };
    if (!validLeaf(id, ctx, expected) || !hasModel(ctx.project, fields[spec.field]) || (spec.option && !spec.options.includes(fields[spec.option])) || (terminalTypes.includes(type) && ctx.children(id).some(child => child.type === 'next'))) ctx.failBlock(id, 'invalid AI model action schema or model');
    return { type, modelId: fields[spec.field], ...(spec.option ? { option: fields[spec.option] } : {}) };
  }
  if (ctx.block.type === 'auto_player_record_score_and_delete_actor') {
    const block = ctx.block;
    if (Object.keys(block.fields || {}).length !== 1 || typeof block.fields.val_name !== 'string' || (block.mutation || '') !== '' || Object.keys(block.shadows || {}).length || block.is_output !== null || ctx.children(id).length) ctx.failBlock(id, 'invalid AI score block schema');
    const ref = ctx.variableRef(id, 'val_name');
    if (ctx.project.variables?.[block.fields.val_name]?.type === 'list') ctx.failBlock(id, 'AI score must use a scalar variable');
    return { type: 'aiRecordScoreAndDelete', ...ref };
  }
  if (ctx.block.type === 'auto_player_set_feature') {
    const block = ctx.block;
    const match = /^<mutation items="([1-5])"\s*(?:\/>|><\/mutation>)$/.exec(block.mutation || '');
    const n = match ? Number(match[1]) : 0;
    const children = ctx.children(id).filter(item => item.type === 'input');
    if (!n || Object.keys(block.fields || {}).length || block.is_output !== null || Object.keys(block.shadows || {}).some(key => !/^FEATURE[0-4]$/.test(key) || Number(key.slice(7)) >= n) || children.length !== n) ctx.failBlock(id, 'invalid AI feature block schema');
    return { type: 'aiSetFeatures', values: Array.from({ length: n }, (_, i) => ctx.expression(ctx.input(id, `FEATURE${i}`, 'value'), ctx.scope)) };
  }
  if (!Object.hasOwn(statementByBlock, ctx.block.type)) return;
  const entry = statementByBlock[ctx.block.type];
  const [name, spec] = entry;
  if (!validLeaf(id, ctx, spec.fields)) ctx.failBlock(id, 'invalid AI or QR statement block schema');
  return { type: name };
}
function parseEvent(item, ctx) {
  const call = item.expression;
  if (item.type !== 'ExpressionStatement' || call?.type !== 'CallExpression' || call.callee.type !== 'Identifier' || call.callee.name !== 'onAIReady') return;
  if (call.arguments.length !== 1 || call.optional) ctx.fail(item, 'onAIReady requires one callback');
  return { event: 'aiReady', body: ctx.body(ctx.callback(call.arguments[0]), new Set()) };
}
function compileEvent(script, ctx) {
  if (script.event !== 'aiReady') return;
  const id = ctx.add('auto_player_on_ai_ready', {}, { shadows: { DO: '' } });
  return { id, connection: { type: 'input', input_type: 'statement', input_name: 'DO' } };
}
function decompileEvent(id, ctx) {
  const block = ctx.block;
  if (block.type !== 'auto_player_on_ai_ready') return;
  const outgoing = ctx.children(id);
  if (Object.keys(block.fields || {}).length || (block.mutation || '') !== '' || block.is_output !== null || Object.keys(block.shadows || {}).some(name => name !== 'DO') || outgoing.length > 1 || outgoing.some(item => item.type !== 'input' || item.input_type !== 'statement' || item.input_name !== 'DO')) ctx.failBlock(id, 'invalid AI ready event schema');
  return { event: 'aiReady', body: outgoing.length ? ctx.statementChain(outgoing[0].child) : [] };
}
module.exports = { reserved, booleanTypes, forbiddenInWarp, terminalTypes, parseEvent, compileEvent, decompileEvent, parseExpression, parseStatement, compileExpression, compileStatement, decompileExpression, decompileStatement };
