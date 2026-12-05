const test = require('node:test');
const assert = require('node:assert/strict');
const { parseJavaScript } = require('../src/compiler/javascript-source');
const { compileSource } = require('../src/compiler/source-compiler');
const { decompileEntity } = require('../src/compiler/source-decompiler');
const { specs } = require('../src/blocks/data-blocks');

function project() {
  const workspace = () => ({ blocks: {}, connections: {}, comments: {} });
  return {
    variable_order: ['v'], broadcasts: { scene: [] },
    variables: { v: { id: 'v', name: 'v', is_global: true, type: 'any', value: 0 } },
    theatre: { actors: { actor: { scene: 'scene', block_data_json: workspace() } }, scenes: { scene: { block_data_json: workspace() } } }
  };
}

test('operator and text blocks compile and round trip', () => {
  const p=project();
  const text=`onStart(() => {
    v = mathUnary('ROOT', 9); v = mathRound('ROUNDUP', 2.2);
    if (numberIs('EVEN', v)) { v = 1; }
    if (isDivisible(v, 2)) { v = 2; }
    v = textLength('hello');
    if (textContains('abc', 'b')) { v = 3; }
    v = calculateText('1+2'); v = convertType('number', '5');
    v = splitText('a,b', ','); v = selectText('abc', 1, 2);
  });`;
  const source=parseJavaScript(p,'actors','actor',text);
  const out=compileSource(p,source,{scoped:true});
  assert.deepEqual(decompileEntity(out,'actors','actor'),source);
  const blocks=Object.values(out.theatre.actors.actor.block_data_json.blocks);
  for (const name of ['mathUnary','mathRound','numberIs','isDivisible','textLength','textContains','calculateText','convertType','splitText','selectText']) assert.ok(blocks.some(b=>b.type===specs[name].block),specs[name].block);
  assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(() => { v = mathUnary('BAD', 1); });`), /Invalid mathUnary option/);
  assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(() => { v = textLength(); });`), /expects 1 arguments/);
});


test('sensing and timer blocks validate options and round trip', () => {
  const p=project();
  const text=`onStart(() => {
    timerControl('start'); timerVisibility('show'); voiceDetection('open');
    v = stageInfo('width'); v = stageInfo('height'); v = timerValue(); v = voiceVolume(); v = deviceOrientation('X'); v = userId();
    if (atBoundary('1')) { v = 1; } if (isRunningDevice('computer')) { v = 2; }
    timerControl('stop'); timerControl('reset'); timerVisibility('hide'); voiceDetection('close');
  });`;
  const source=parseJavaScript(p,'actors','actor',text);
  const out=compileSource(p,source,{scoped:true});
  assert.deepEqual(decompileEntity(out,'actors','actor'),source);
  assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(() => { v = stageInfo('bad'); });`), /Invalid stageInfo option/);
  assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(() => { timerControl('bad'); });`), /Invalid timerControl option/);
});


test('list searching uses existing global list references', () => {
  const p=project(); p.variables.l={id:'l',name:'items',is_global:true,type:'list',value:[]}; p.variable_order.push('l');
  const source=parseJavaScript(p,'actors','actor',`onStart(() => { v = listIndexOf(listRef('l'), 5); if (listContains(listRef('l'), 5)) { v = 1; } });`);
  const out=compileSource(p,source,{scoped:true});
  assert.deepEqual(decompileEntity(out,'actors','actor'),source);
  assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(() => { v = listIndexOf(listRef('missing'), 5); });`), /existing global list ID/);
  assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(() => { v = listIndexOf(5, 5); });`), /requires listRef/);
});

test('same-named global lists retain their IDs through compilation and decompilation', () => {
  const p=project();
  for (const id of ['l1','l2']) { p.variables[id]={id,name:'items',is_global:true,type:'list',value:[]}; p.variable_order.push(id); }
  const source=parseJavaScript(p,'actors','actor',`onStart(() => { appendList('l1', 5); v = listItem('l1', 1); v = listLength('l1'); if (listContains(listRef('l1'), 5)) { showList(listRef('l1')); } copyList(listRef('l2'), listRef('l1')); });`);
  const out=compileSource(p,source,{scoped:true});
  const decoded=decompileEntity(out,'actors','actor');
  const rebuilt=compileSource(out,decoded,{scoped:true});
  const references = Object.values(rebuilt.theatre.actors.actor.block_data_json.blocks).filter(b => b.type === 'lists_get' || b.type === 'show_hide_list').map(b => b.fields.VAR);
  assert.equal(references.filter(id => id === 'l1').length, 6);
  assert.equal(references.filter(id => id === 'l2').length, 1);
  const ambiguous=structuredClone(decoded);
  delete ambiguous.entities[0].scripts[0].body[0].variableId;
  assert.throws(() => compileSource(out,ambiguous,{scoped:true}), /Ambiguous variable/);
});

test('same-named global scalar variables retain their IDs', () => {
  const p=project(); p.variables.other={id:'other',name:'v',is_global:true,type:'any',value:0}; p.variable_order.push('other');
  const source=parseJavaScript(p,'actors','actor',`onStart(() => { setVar('v', getVar('other')); changeVar('v', 2); showVar('other'); });`);
  const out=compileSource(p,source,{scoped:true});
  const decoded=decompileEntity(out,'actors','actor');
  const rebuilt=compileSource(out,decoded,{scoped:true});
  const blocks=Object.values(rebuilt.theatre.actors.actor.block_data_json.blocks);
  assert.equal(blocks.find(b=>b.type==='variables_set').fields.VAR,'v');
  assert.equal(blocks.find(b=>b.type==='variables_get').fields.VAR,'other');
  assert.equal(blocks.find(b=>b.type==='change_variable').fields.valname,'v');
  assert.equal(blocks.find(b=>b.type==='show_hide_variable').fields.VAR,'other');
});

test('existing local lists are scoped to their owner and preserve their IDs', () => {
  const p=project();
  p.variables.local={id:'local',name:'items',is_global:false,current_entity:'actor',type:'list',value:[]};
  p.variables.foreign={id:'foreign',name:'items',is_global:false,current_entity:'other',type:'list',value:[]};
  p.variable_order.push('local','foreign');
  const source=parseJavaScript(p,'actors','actor',`onStart(()=>{appendList('local',5); v=listItem('local',1); v=listLength('local'); if(listContains(listRef('local'),5)){replaceListItem(listRef('local'),1,9);} showList(listRef('local')); hideList(listRef('local'));});`);
  const out=compileSource(p,source,{scoped:true});
  const decoded=decompileEntity(out,'actors','actor');
  const rebuilt=compileSource(out,decoded,{scoped:true});
  const refs=Object.values(rebuilt.theatre.actors.actor.block_data_json.blocks).filter(b=>b.type==='lists_get'||b.type==='show_hide_list');
  assert.ok(refs.length>=6);assert.ok(refs.every(b=>b.fields.VAR==='local'));
  assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(()=>{v=listLength('foreign');});`),/list ID/);
  assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(()=>{showList(listRef('foreign'));});`),/accessible local list/);
});

test('legacy variable visibility preserves the original block types', () => {
  const p=project();
  const source=parseJavaScript(p,'actors','actor',`onStart(()=>{showLegacyVar('v'); hideLegacyVar('v');});`);
  const out=compileSource(p,source,{scoped:true});
  assert.deepEqual(decompileEntity(out,'actors','actor'),source);
  const blocks=Object.values(out.theatre.actors.actor.block_data_json.blocks);
  assert.ok(blocks.some(b=>b.type==='show_variable')); assert.ok(blocks.some(b=>b.type==='hide_variable'));
  assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(()=>{showLegacyVar('missing');});`),/accessible scalar/);
});


test('list replacement, copy and visibility round trip', () => {
  const p=project(); p.variables.l={id:'l',name:'items',is_global:true,type:'list',value:[]}; p.variables.l2={id:'l2',name:'other',is_global:true,type:'list',value:[]}; p.variable_order.push('l','l2');
  const source=parseJavaScript(p,'actors','actor',`onStart(() => { replaceListItem(listRef('l'), 1, 9); copyList(listRef('l2'), listRef('l')); showList(listRef('l')); hideList(listRef('l2')); });`);
  const out=compileSource(p,source,{scoped:true});
  assert.deepEqual(decompileEntity(out,'actors','actor'),source);
  assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(() => { copyList(listRef('l'), 3); });`), /requires listRef/);
});


test('cloud list read, search, insert and replace validate references and round trip', () => {
  const p=project(); p.cloud_variables={cloud:{type:'public_list', name:'Cloud'}};
  const source=parseJavaScript(p,'actors','actor',`onStart(() => { v = cloudItem('cloud', 1); v = cloudIndexOf('cloud', 3); if (cloudContains('cloud', 3)) { v = 1; } insertCloudList('cloud', 9, 1); replaceCloudItem('cloud', 1, 10); });`);
  const out=compileSource(p,source,{scoped:true});
  assert.deepEqual(decompileEntity(out,'actors','actor'),source);
  assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(() => { v = cloudItem('missing', 1); });`), /public cloud list ID/);
});


test('cloud variable change, visibility and ranking state round trip', () => {
  const p=project(); p.cloud_variables={c:{type:'private',name:'cloud'},l:{type:'public_list'}};
  const source=parseJavaScript(p,'actors','actor',`onStart(() => { changeCloud('c','increase', 2); changeCloud('c','decrease', 1); showCloudVariable('c'); hideCloudVariable('c'); if (rankingIs('show')) { v = 1; } });`);
  const out=compileSource(p,source,{scoped:true});
  assert.deepEqual(decompileEntity(out,'actors','actor'),source);
  assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(() => { showCloudVariable('l'); });`), /scalar cloud ID/);
});


test('distance and actor visibility sensors validate entity targets', () => {
  const p=project(); p.theatre.actors.other={scene:'scene',block_data_json:{blocks:{},connections:{},comments:{}}};
  const source=parseJavaScript(p,'actors','actor',`onStart(() => { v = runningDevice(); v = distanceTo('__mouse'); v = distanceTo('other'); if (actorHidden('__self')) { v = 1; } if (actorHidden('other')) { v = 2; } });`);
  const out=compileSource(p,source,{scoped:true});
  assert.deepEqual(decompileEntity(out,'actors','actor'),source);
  assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(() => { v = distanceTo('missing'); });`), /actor in the same scene/);
});


test('scene membership sensor validates scene and round trips', () => {
  const p=project();
  const source=parseJavaScript(p,'actors','actor',`onStart(() => { if (screenIs('scene', 'true')) { v = 1; } });`);
  const out=compileSource(p,source,{scoped:true});
  assert.deepEqual(decompileEntity(out,'actors','actor'),source);
  assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(() => { if (screenIs('missing','true')) {} });`), /existing scene ID/);
});

test('scene membership accepts dynamic screen names and indices', () => {
  const p=project();
  const source=parseJavaScript(p,'actors','actor',`onStart(() => { if (screenIsValue(v, 'true')) { v = 1; } if (screenIsValue(2, 'false')) { v = 2; } });`);
  const out=compileSource(p,source,{scoped:true});
  assert.deepEqual(decompileEntity(out,'actors','actor'),source);
  assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(() => { if (screenIsValue(v, 'bad')) {} });`), /scene expression/);
});


test('boolean constants and negation require boolean operands', () => {
  const p=project();
  const source=parseJavaScript(p,'actors','actor',`onStart(() => { if (true) { v = 1; } if (boolValue('TRUE')) { v = 2; } if (boolNot(numberIs('EVEN', 2))) { v = 3; } if (!numberIs('ODD', 2) && !false) { v = 4; } });`);
  const out=compileSource(p,source,{scoped:true});
  assert.deepEqual(decompileEntity(out,'actors','actor'),source);
  assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(() => { if (boolNot(5)) {} });`), /requires a boolean expression/);
  assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(() => { if (!5) {} });`), /Logical negation requires a boolean expression/);
});


test('variable text selector handles one or two indices', () => {
  const p=project(); const source=parseJavaScript(p,'actors','actor',`onStart(() => { v = textChars('abc', 1); v = textChars('abc', 1, 2); });`);
  const out=compileSource(p,source,{scoped:true}); assert.deepEqual(decompileEntity(out,'actors','actor'),source);
  assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(() => { v = textChars('abc'); });`), /textChars requires/);
});


test('additional trigonometry, time, key and mouse states round trip', () => {
  const p=project(); const source=parseJavaScript(p,'actors','actor',`onStart(() => { v = tan(1) + asin(1) + acos(1) + atan(1); v = currentTime('week'); v = currentTime('week_num'); if (keyReleased('any')) { v = 1; } if (mouseUp()) { v = 2; } });`);
  const out=compileSource(p,source,{scoped:true}); assert.deepEqual(decompileEntity(out,'actors','actor'),source);
});


test('last-item list access and deletion use no index input', () => {
  const p=project(); p.variables.l={id:'l',name:'items',is_global:true,type:'list',value:[]}; p.variable_order.push('l');
  const source=parseJavaScript(p,'actors','actor',`onStart(() => { v = listLast('l'); deleteListLast('l'); });`);
  const out=compileSource(p,source,{scoped:true});
  const rebuilt=decompileEntity(out,'actors','actor');
  const first=rebuilt.entities[0].scripts[0].body;
  assert.equal(first[0].value.mode,'last'); assert.equal(first[1].mode,'last');
  for (const b of Object.values(out.theatre.actors.actor.block_data_json.blocks).filter(b=>['lists_get_value','lists_delete'].includes(b.type))) assert.equal(b.fields.TYPE,'last');
});


test('power arithmetic compiles to native power and round trips', () => {
  const p=project(); const source=parseJavaScript(p,'actors','actor',`onStart(() => { v = 2 ** 3; });`);
  const out=compileSource(p,source,{scoped:true}); assert.deepEqual(decompileEntity(out,'actors','actor'),source);
  assert.equal(Object.values(out.theatre.actors.actor.block_data_json.blocks).find(b=>b.type==='math_arithmetic').fields.OP,'POWER');
  assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(() => { repeat(10 ** 999, () => {}); });`), /NaN or infinite/);
});


test('collision sensors validate scene targets and colors', () => {
  const p=project(); p.theatre.actors.other={scene:'scene',block_data_json:{blocks:{},connections:{},comments:{}}};
  const source=parseJavaScript(p,'actors','actor',`onStart(() => { if (collides('__self','other')) { v = 1; } if (collides('__self','__edge_left')) { v = 2; } if (touchingColor('__self','#ff0066')) { v = 3; } });`);
  const out=compileSource(p,source,{scoped:true}); assert.deepEqual(decompileEntity(out,'actors','actor'),source);
  assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(() => { if (collides('__self','missing')) {} });`), /valid same-scene targets/);
});


test('actor built-in attributes and public cloud scalars round trip', () => {
  const p=project(); p.theatre.actors.other={scene:'scene',block_data_json:{blocks:{},connections:{},comments:{}}}; p.cloud_variables={c:{type:'public'},l:{type:'public_list'}};
  const source=parseJavaScript(p,'actors','actor',`onStart(() => { v = actorAttribute('other','17'); v = actorAttribute('__self','3'); v = cloudValue('c'); setCloud('c',5); });`);
  const out=compileSource(p,source,{scoped:true}); assert.deepEqual(decompileEntity(out,'actors','actor'),source);
  assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(() => { v = actorAttribute('other','18'); });`), /valid built-in or local variable attribute/);
  assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(() => { v = cloudValue('l'); });`), /Expected an existing/);
});


test('cloud list last mode omits the index input', () => {
  const p=project(); p.cloud_variables={c:{type:'public_list'}};
  const source=parseJavaScript(p,'actors','actor',`onStart(() => { v = cloudLastItem('c'); replaceCloudLast('c', 3); });`);
  const out=compileSource(p,source,{scoped:true}); assert.deepEqual(decompileEntity(out,'actors','actor'),source);
  for(const b of Object.values(out.theatre.actors.actor.block_data_json.blocks).filter(b=>['cloud_lists_get_value','cloud_lists_replace'].includes(b.type))) assert.equal(b.fields.TYPE,'last');
});


test('replace last list item omits the index input', () => {
  const p=project(); p.variables.l={id:'l',name:'items',is_global:true,type:'list',value:[]}; p.variable_order.push('l');
  const source=parseJavaScript(p,'actors','actor',`onStart(() => { replaceListLast(listRef('l'), 3); });`);
  const out=compileSource(p,source,{scoped:true}); assert.deepEqual(decompileEntity(out,'actors','actor'),source);
});


test('cloud list deletion supports nth, last and all native modes', () => {
  const p=project(); p.cloud_variables={c:{type:'public_list'}};
  const source=parseJavaScript(p,'actors','actor',`onStart(() => { deleteCloudList('c', 1); deleteCloudLast('c'); clearCloudList('c'); });`);
  const out=compileSource(p,source,{scoped:true}); assert.deepEqual(decompileEntity(out,'actors','actor'),source);
  assert.deepEqual(Object.values(out.theatre.actors.actor.block_data_json.blocks).filter(b=>b.type==='cloud_lists_delete').map(b=>b.fields.TYPE), ['nth','last','all']);
});


test('actor property reads only the target actor local variable', () => {
  const p=project(), id='12345678-1234-1234-1234-123456789abc';
  p.theatre.actors.other={scene:'scene',block_data_json:{blocks:{},connections:{},comments:{}}};
  p.variables[id]={id,name:'hp',is_global:false,current_entity:'other',type:'any',value:5}; p.variable_order.push(id);
  const source=parseJavaScript(p,'actors','actor',`onStart(() => { v = actorAttribute('other','${id}'); });`);
  const out=compileSource(p,source,{scoped:true}); assert.deepEqual(decompileEntity(out,'actors','actor'),source);
  assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(() => { v = actorAttribute('__self','${id}'); });`), /valid built-in or local variable/);
});


test('shadow wrappers and native boolean combination round trip', () => {
  const p=project(); const source=parseJavaScript(p,'actors','actor',`onStart(() => { v = shadowNumber(5); v = shadowText('x'); if (logicAnd(boolValue('TRUE'), numberIs('EVEN',2))) { v = 1; } if (logicOr(boolValue('FALSE'), boolValue('TRUE'))) { v = 2; } });`);
  const out=compileSource(p,source,{scoped:true}); assert.deepEqual(decompileEntity(out,'actors','actor'),source);
  assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(() => { if (logicAnd(boolValue('TRUE'),5)) {} });`), /two boolean expressions/);
});


test('cloud append supports first and last positions', () => {
  const p=project(); p.cloud_variables={c:{type:'public_list'}};
  const source=parseJavaScript(p,'actors','actor',`onStart(() => { prependCloudList('c', 1); appendCloudList('c', 2); });`);
  const out=compileSource(p,source,{scoped:true}); assert.deepEqual(decompileEntity(out,'actors','actor'),source);
  assert.deepEqual(Object.values(out.theatre.actors.actor.block_data_json.blocks).filter(b=>b.type==='cloud_lists_append').map(b=>b.fields.POS), ['first','last']);
});


test('NEQ comparison and connected users are available through JavaScript', () => {
  const p=project(); const source=parseJavaScript(p,'actors','actor',`onStart(() => { v = connectedUsers(); if (notEquals(v, 2)) { v = 1; } });`);
  const out=compileSource(p,source,{scoped:true}); assert.deepEqual(decompileEntity(out,'actors','actor'),source);
});
