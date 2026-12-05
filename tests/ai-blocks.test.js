const test = require('node:test');
const assert = require('node:assert/strict');
const { parseJavaScript } = require('../src/compiler/javascript-source');
const { compileSource } = require('../src/compiler/source-compiler');
const { decompileEntity } = require('../src/compiler/source-decompiler');

function project() {
  return { variable_order: ['result'], broadcasts: { scene: [] }, variables: { result: { id: 'result', name: 'result', is_global: true, type: 'any', value: 0 } }, theatre: { actors: { actor: { scene: 'scene', block_data_json: { blocks: {}, connections: {}, comments: {} } } }, scenes: { scene: { block_data_json: { blocks: {}, connections: {}, comments: {} } } } } };
}
test('QR camera blocks compile, validate inputs and round trip', () => {
  const p = project();
  const src = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { scanQRCode(); result = qrCodeResult(); showQRCodeResult(); scanQRCodeLegacy(); });');
  const out = compileSource(p, src, { scoped: true });
  assert.deepEqual(decompileEntity(out, 'actors', 'actor'), src);
  const blocks = Object.values(out.theatre.actors.actor.block_data_json.blocks);
  assert.deepEqual(blocks.find(b => b.type === 'turn_on_the_camera').fields, { scan_type: 'qr_code' });
  for (const name of ['get_recognition_result', 'display_recognition_result', 'turn_on_the_qrcode_camera']) assert.ok(blocks.some(b => b.type === name));
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { scanQRCode(1); });'), /requires no arguments/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { result = qrCodeResult(1); });'), /requires no arguments/);
});

test('AI game simple action and status blocks compile and round trip', () => {
  const p = project();
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { aiRunGame(); if (aiActorIsDead()) { aiActorDie(); } aiMakeDecision(); });');
  const result = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  const types = Object.values(result.theatre.actors.actor.block_data_json.blocks).map(b => b.type);
  for (const name of ['auto_player_run_game_ai', 'auto_player_actor_die', 'auto_player_actor_is_dead', 'auto_player_make_decision']) assert.ok(types.includes(name));
});

test('AI feature inputs preserve expressions and reject invalid counts', () => {
  const p = project();
  const src = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { aiSetFeatures(1, result + 3); });');
  const out = compileSource(p, src, { scoped: true });
  assert.deepEqual(decompileEntity(out, 'actors', 'actor'), src);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { aiSetFeatures(1, 2, 3, 4, 5, 6); });'), /1 to 5/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { aiSetFeatures(); });'), /1 to 5/);
});

test('AI score deletion uses a scalar variable and terminates the script', () => {
  const p = project();
  const src = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { aiRecordScoreAndDelete("result"); });');
  const out = compileSource(p, src, { scoped: true });
  assert.deepEqual(decompileEntity(out, 'actors', 'actor'), src);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { aiRecordScoreAndDelete("missing"); });'), /accessible scalar/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { aiRecordScoreAndDelete("result"); aiRunGame(); });'), /final statement|terminal/i);
  const invalid = structuredClone(src);
  invalid.entities[0].scripts[0].body.push({ type: 'aiRunGame' });
  assert.throws(() => compileSource(p, invalid, { scoped: true }), /final statement|terminal/i);
});

test('camera-dependent QR statements are rejected inside warp', () => {
  const p = project();
  for (const name of ['scanQRCode', 'scanQRCodeLegacy', 'showQRCodeResult']) {
    const src = parseJavaScript(p, 'actors', 'actor', `onStart(() => { warp(() => { ${name}(); }); });`);
    assert.throws(() => compileSource(p, src, { scoped: true }), /cannot be used inside warp/);
  }
});

test('machine learning result expressions compile and round trip', () => {
  const p = project();
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { result = mlResult(); result = mlProbability(); });');
  const out = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(out, 'actors', 'actor'), source);
});

test('AI ready event compiles as an event with a statement body', () => {
  const p = project();
  const source = parseJavaScript(p, 'actors', 'actor', 'onAIReady(() => { aiSetFeatures(1); aiMakeDecision(); });');
  const result = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(result, 'actors', 'actor'), source);
  assert.ok(Object.values(result.theatre.actors.actor.block_data_json.blocks).some(b => b.type === 'auto_player_on_ai_ready'));
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onAIReady(1);'), /Expected/);
});

test('AI model actions require model metadata and validate options', () => {
  const p = project(); p.toolbox = {}; p.models = { m: { id: 'm', name: 'Model' } };
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { mlTrain("m"); aiUseModelSupervised("m"); aiUseModelUnsupervised("m", "20"); aiTrainAndRestart("m", "evolution"); });');
  const out = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(out, 'actors', 'actor'), source);
  assert.equal(out.toolbox.block_ai_classification, true);
  assert.equal(out.toolbox.block_ai_game, true);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { mlTrain("missing"); });'), /existing model/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { aiUseModelUnsupervised("m", "7"); });'), /valid option/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { aiTrainAndRestart("m", "evolution"); aiRunGame(); });'), /final statement/);
});

test('AI model initialization preserves layer inputs and model metadata', () => {
  const p = project(); p.toolbox = {}; p.models = { m: { id: 'm', name: 'Model' } };
  const source = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { aiInitModel("m", 2, 3, 4, result); });');
  const out = compileSource(p, source, { scoped: true });
  assert.equal(out.toolbox.block_ai_game, true);
  assert.deepEqual(decompileEntity(out, 'actors', 'actor'), source);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { aiInitModel("m", 2, 3); });'), /1 to 4 layers/);
});

test('AI Lab blocks require model metadata and preserve features and classes', () => {
  const p = project(); p.toolbox = {}; p.ai_lab = { m: { model_state: { id: 'm', model_name: 'Model & "one"', features: ['a', 'b'], classifications: ['yes', 'no'] } } };
  const text = 'onStart(() => { result = aiLabPredict("m", 1, result); result = aiLabConfidence("m", 2, 3); result = aiLabClassify("m", "yes"); aiLabAddData("m", "no", 4, 5); });';
  const source = parseJavaScript(p, 'actors', 'actor', text);
  const out = compileSource(p, source, { scoped: true });
  assert.equal(out.toolbox.ai_lab, true);
  assert.deepEqual(decompileEntity(out, 'actors', 'actor'), source);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { result = aiLabPredict("m", 1); });'), /matching feature count/);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { aiLabAddData("m", "bad", 1, 2); });'), /valid class/);
});

test('machine learning input/output tensors reference existing lists', () => {
  const p = project(); p.toolbox = {}; p.variables.a = {id:'a',name:'first',type:'list',is_global:true,value:[]}; p.variables.b = {id:'b',name:'second',type:'list',is_global:true,value:[]}; p.variable_order.push('a', 'b');
  const src = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { mlInputLists("a", "b"); mlOutputList("b"); });');
  const out = compileSource(p, src, { scoped: true });
  assert.deepEqual(decompileEntity(out, 'actors', 'actor'), src);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { mlOutputList("result"); });'), /global list/);
});

test('AI action references require no-argument functions and round trip', () => {
  const p = project();
  const source = parseJavaScript(p, 'actors', 'actor', 'function jump() { penUp(); } onStart(() => { aiSetActions("jump", "auto_player_no_action"); aiRecordFeaturesForAction("jump"); });');
  const out = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(out, 'actors', 'actor'), source);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'function jump(x) {} onStart(() => { aiSetActions("jump"); });'), /no-argument/);
});

test('ML layer configuration and prediction preserve input expressions', () => {
  const p = project(); p.toolbox = {}; p.models = { m: { id: 'm', name: 'Model' } };
  const src = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { mlSetLayers("m", 3, 4); mlPredict("m", 1, result); });');
  const out = compileSource(p, src, { scoped: true });
  assert.deepEqual(decompileEntity(out, 'actors', 'actor'), src);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { mlPredict("missing", 1); });'), /existing model/);
});

test('machine learning matrix slice checks matrix IDs and direction', () => {
  const p = project(); p.toolbox = {}; p.matrix = { table: { id: 'table', name: 'Table' } };
  const src = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { result = mlMatrixSlice("table", "row", 2); });');
  const out = compileSource(p, src, { scoped: true });
  assert.deepEqual(decompileEntity(out, 'actors', 'actor'), src);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { result = mlMatrixSlice("missing", "row", 1); });'), /existing matrix/);
});

test('ML tensor inputs can use matrix and probability expressions', () => {
  const p = project(); p.toolbox = {}; p.matrix = { t: { id:'t',name:'Table' } };
  const src = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { mlInputLists(mlMatrixSlice("t", "column", 1)); mlOutputList(mlProbability()); });');
  const out = compileSource(p, src, { scoped: true });
  assert.deepEqual(decompileEntity(out, 'actors', 'actor'), src);
});

test('procedure dropdown references a declared local function', () => {
  const p = project();
  const source = parseJavaScript(p, 'actors', 'actor', 'function run(x) { penUp(); } onStart(() => { result = procedureName("run"); });');
  const out = compileSource(p, source, { scoped: true });
  assert.deepEqual(decompileEntity(out, 'actors', 'actor'), source);
  assert.throws(() => parseJavaScript(p, 'actors', 'actor', 'onStart(() => { result = procedureName("absent"); });'), /existing local function/);
});

test('ML layer mutation preserves non-default native value', () => {
  const p = project(); p.toolbox = {}; p.models = { m: { id: 'm', name: 'Model' } };
  const src = parseJavaScript(p, 'actors', 'actor', 'onStart(() => { mlSetLayers("m", 3); });');
  src.entities[0].scripts[0].body[0].defaultValue = 2;
  const out = compileSource(p, src, { scoped: true });
  assert.deepEqual(decompileEntity(out, 'actors', 'actor'), src);
});
test('machine learning list references retain IDs when names collide', () => {
  const p = project(); p.toolbox = {}; p.variables.a={id:'a',name:'same',type:'list',is_global:true,value:[]}; p.variables.b={id:'b',name:'same',type:'list',is_global:true,value:[]}; p.variable_order.push('a','b');
  const src=parseJavaScript(p,'actors','actor','onStart(() => { mlInputLists("a", "b"); mlOutputList("b"); });');
  const out=compileSource(p,src,{scoped:true}); assert.deepEqual(decompileEntity(out,'actors','actor'),src);
  assert.deepEqual(src.entities[0].scripts[0].body[0].lists.map(x=>x.variableId),['a','b']);
});
test('AI score references preserve ambiguous global variable IDs', () => {
  const p=project();p.variables.other={id:'other',name:'result',type:'any',is_global:true,value:0};p.variable_order.push('other');
  const src=parseJavaScript(p,'actors','actor','onStart(() => { aiRecordScoreAndDelete("other"); });');
  assert.equal(src.entities[0].scripts[0].body[0].variableId,'other');
  assert.deepEqual(decompileEntity(compileSource(p,src,{scoped:true}),'actors','actor'),src);
});
