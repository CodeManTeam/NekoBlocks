const test=require('node:test');
const assert=require('node:assert/strict');
const {parseJavaScript}=require('../src/compiler/javascript-source');
const {compileSource}=require('../src/compiler/source-compiler');
const {decompileEntity}=require('../src/compiler/source-decompiler');
const project=()=>({variable_order:[],broadcasts:{scene:[]},variables:{},theatre:{actors:{actor:{scene:'scene',block_data_json:{blocks:{},connections:{},comments:{}}}},scenes:{scene:{block_data_json:{blocks:{},connections:{},comments:{}}}}}});
test('legacy rotate-around blocks retain an explicit self actor ID',()=>{
 const p=project(), source=parseJavaScript(p,'actors','actor','onStart(() => { rotateAround("actor", 15); });');
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
});
test('appearance, motion and lifecycle blocks round trip and validate options',()=>{
 const p=project(), js='onStart(() => { clearEffects(); flip("0"); setRotationType("1"); shake(2); bounceAtEdge(); disposeClone(); terminateProject(); }); onClick(() => { restartProject(); });';
 const source=parseJavaScript(p,'actors','actor',js), result=compileSource(p,source,{scoped:true});
 assert.deepEqual(decompileEntity(result,'actors','actor'),source);
 assert.throws(()=>parseJavaScript(p,'actors','actor','onStart(() => { flip("invalid"); });'),/Invalid/);
 assert.throws(()=>parseJavaScript(p,'actors','actor','onStart(() => { terminateProject(); shake(2); });'),/final statement/);
});

test('coordinates, gliding, dragging, fade and effects compile and round trip',()=>{
 const p=project(), js='onStart(() => { setCoordinate("x", 20); decreaseCoordinate("x", 5); glideTo(1, 2, 3); glideCoordinate("y", "decrease", 2, 40); setDraggable("1"); fadeVisibility("show", 2); changeEffect("3", "increase", 5); });';
 const source=parseJavaScript(p,'actors','actor',js);
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
});

test('keyboard and swipe event hats round trip',()=>{
 const p=project(), js='onKey("down", "38", () => { changeX(2); }); onKey("up", "any", () => {}); onSwipe("left", () => { changeY(2); }); onSelfMouse("mouse_up", () => { changeY(1); });';
 const source=parseJavaScript(p,'actors','actor',js);
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
 assert.throws(()=>parseJavaScript(p,'actors','actor','onSwipe("bad", () => {});'),/Invalid/);
});

test('pen path and property blocks compile and round trip',()=>{
 const p=project(), js='onStart(() => { stampImage(); beginPenPath(); closePenPath(); setPenPath("start_point"); setPenLayer("above"); changePenSize("increase", 2); setPenProperty("hue", 20); changePenProperty("alpha", "decrease", 5); });';
 const source=parseJavaScript(p,'actors','actor',js);
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
});

test('broadcast without waiting registers its message and round trips',()=>{
 const p=project(), source=parseJavaScript(p,'actors','actor','onStart(() => { broadcast("hello"); });');
 const result=compileSource(p,source,{scoped:true});
 assert.deepEqual(result.broadcasts.scene,['hello']);
 assert.deepEqual(decompileEntity(result,'actors','actor'),source);
});
test('dynamic messages preserve expressions in broadcasts and listeners',()=>{
 const p=project();p.variable_order=['v'];p.variables.v={id:'v',name:'v',is_global:true,type:'any',value:0};
 const source=parseJavaScript(p,'actors','actor','onStart(() => { broadcast(v); broadcastAndWait(joinText("m", v)); }); onMessage(v, () => { shake(1); });');
 const compiled=compileSource(p,source,{scoped:true});assert.deepEqual(decompileEntity(compiled,'actors','actor'),source);assert.deepEqual(compiled.broadcasts.scene,[]);
 const selector=parseJavaScript(p,'actors','actor','onStart(() => { broadcast(messageRef("hello")); });');
 const selectorProject=compileSource(p,selector,{scoped:true});assert.deepEqual(decompileEntity(selectorProject,'actors','actor'),selector);assert.deepEqual(selectorProject.broadcasts.scene,['hello']);
});
test('mirror and tell validate same-scene actor targets',()=>{
 const p=project();p.theatre.actors.other={scene:'scene',block_data_json:{blocks:{},connections:{},comments:{}}};p.theatre.actors.away={scene:'away'};
 const source=parseJavaScript(p,'actors','actor','onStart(() => { cloneActor("__self"); cloneActor("other"); tellActor("other", () => {}); });');
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
 assert.throws(()=>parseJavaScript(p,'actors','actor','onStart(() => { cloneActor("away"); });'),/another scene/);
 assert.throws(()=>parseJavaScript(p,'actors','actor','onCloneStart(() => { cloneActor("__self"); });'),/cannot clone itself/);
 const invalid=structuredClone(source);invalid.entities[0].scripts[0].body[2].actorId='away';assert.throws(()=>compileSource(p,invalid,{scoped:true}),/out-of-scene/);
});

test('motion target blocks validate mouse/random and same-scene actors',()=>{
 const p=project();p.theatre.actors.other={scene:'scene',block_data_json:{blocks:{},connections:{},comments:{}}};
 const source=parseJavaScript(p,'actors','actor','onStart(() => { faceTarget("__mouse"); moveToTarget("__pointer"); faceTarget("other"); moveToTarget("__random"); rotateAround("other", 30); });');
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
 assert.throws(()=>parseJavaScript(p,'actors','actor','onStart(() => { faceTarget("missing"); });'),/Invalid/);
});

test('text stamp preserves alignment and both inputs',()=>{
 const p=project(),source=parseJavaScript(p,'actors','actor','onStart(() => { stampText("center", "hello", 18); });');
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
});

test('previous costume and all four layer options round trip',()=>{
 const p=project(),source=parseJavaScript(p,'actors','actor','onStart(() => { previousCostume(); setLayer("peak"); setLayer("bottom"); setLayer("previous_level"); setLayer("next_level"); });');
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
});

test('stage dialog preserves same-scene actor and text',()=>{
 const p=project();p.theatre.actors.other={scene:'scene',block_data_json:{blocks:{},connections:{},comments:{}}};p.theatre.actors.away={scene:'elsewhere'};
 const source=parseJavaScript(p,'actors','actor','onStart(() => { stageDialog("__self", "hello"); stageDialog("other", 42); });');
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
 assert.throws(()=>parseJavaScript(p,'actors','actor','onStart(() => { stageDialog("away", "hello"); });'),/same scene/);
 const sceneSource=parseJavaScript(p,'scenes','scene','onStart(() => { stageDialog("actor", "hello"); });');
 assert.deepEqual(decompileEntity(compileSource(p,sceneSource,{scoped:true}),'scenes','scene'),sceneSource);
});

test('other actor visibility preserves target and option',()=>{
 const p=project();p.theatre.actors.other={scene:'scene',block_data_json:{blocks:{},connections:{},comments:{}}};p.theatre.groups={group:{}};p.theatre.scenes.scene.group_order=['group'];
 const source=parseJavaScript(p,'actors','actor','onStart(() => { setActorVisibility("other", "hide"); setActorVisibility("other", "show"); setActorVisibility("other", "grad_hide", 2); setActorVisibility("group", "grad_show", 1); });');
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
 assert.throws(()=>parseJavaScript(p,'actors','actor','onStart(() => { setActorVisibility("__pointer", "hide"); });'),/same-scene/);
 const compiled=compileSource(p,source,{scoped:true});
 const block=Object.values(compiled.theatre.actors.actor.block_data_json.blocks).find(b=>b.type==='set_entity_show_hide'&&b.fields.type==='grad_show');
 block.mutation='<mutation time="cached-input-id" need_text="true"/>';
 assert.deepEqual(decompileEntity(compiled,'actors','actor'),source);
});
test('clone index, count and property expressions preserve targets',()=>{
 const p=project();p.theatre.actors.other={scene:'scene',block_data_json:{blocks:{},connections:{},comments:{}}};
 const source=parseJavaScript(p,'actors','actor','onStart(() => { cloneAt("other", 5, 6); shake(cloneIndex()); shake(cloneCount("other")); shake(cloneProperty("__self", 1, "0")); disposeLegacyClone(); });');
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
 assert.throws(()=>parseJavaScript(p,'actors','actor','onStart(() => { shake(cloneCount("missing")); });'),/clone target/);
});
test('synchronous tell preserves body and forbids warp',()=>{
 const p=project();p.theatre.actors.other={scene:'scene',block_data_json:{blocks:{},connections:{},comments:{}}};
 const source=parseJavaScript(p,'actors','actor','onStart(() => { tellActor("other", () => { shake(2); }); syncTell("other", () => { shake(1); }); });');
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
 const warp=parseJavaScript(p,'actors','actor','onStart(() => { warp(() => { syncTell("other", () => {}); }); });');
 assert.throws(()=>compileSource(p,warp,{scoped:true}),/cannot be used inside warp/);
});
test('appearance scale and dimension controls preserve fields',()=>{
 const p=project(),source=parseJavaScript(p,'actors','actor','onStart(() => { changeScale("decrease", 3); setDimension("width", 80); changeDimension("height", "increase", 5); changeLegacyScale(2); changeLegacySize("scale", 3); changeLegacyDimension("width", 4); setLegacyEffect("1", 10); changeLegacyEffect("2", 1); changeLegacyEffect2("3", 2); bringToTop(); changeLegacyLayer(1); setLegacyCostumeIndex(2); nextLegacyCostume(); legacyFadeIn(1); legacyFadeOut(1); });');
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
 assert.throws(()=>parseJavaScript(p,'actors','actor','onStart(() => { setDimension("depth", 1); });'),/Invalid/);
});
test('legacy costume ID refers to an existing actor costume',()=>{
 const p=project();p.theatre.actors.actor.styles=['costume'];
 const source=parseJavaScript(p,'actors','actor','onStart(() => { setLegacyCostume("costume"); });');
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
 assert.throws(()=>parseJavaScript(p,'actors','actor','onStart(() => { setLegacyCostume("missing"); });'),/costume ID/);
});
test('dialog, choice and legacy coordinate blocks round trip',()=>{
 const p=project(),source=parseJavaScript(p,'actors','actor','onStart(() => { askAndChoose("question", "a", "b", "c", "d"); sayFor("say", choice("select_content"), 2); sayUntilFinished("think", legacyChoice()); showLegacyStageDialog(legacyChoiceIndex()); changeLegacyCoordinate("x", 1); glideLegacyCoordinate("y", 2, 3); changeLegacyPenShade(1); changeLegacyPenSize(2); changeLegacyPenProperty("hue", 3); switchLegacySceneIndex(1); resetLegacyTimer(); });');
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
});
test('legacy sensing preserves screen and actor attribute fields',()=>{
 const p=project(),source=parseJavaScript(p,'actors','actor','onCondition(legacyScreenIs("true", 1), () => { shake(legacyActorAttribute("__self", "0")); shake(legacyActorAttribute2("__self", "15")); });');
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
});
test('break block can be represented inside a loop',()=>{
 const p=project(),source=parseJavaScript(p,'actors','actor','onStart(() => { repeat(2, () => { breakLoop(); }); });');
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
 assert.throws(()=>parseJavaScript(p,'actors','actor','onStart(() => { breakLoop(); });'),/inside a loop/);
 const invalid=structuredClone(source);invalid.entities[0].scripts[0].body=[{type:'breakLoop'}];
 assert.throws(()=>compileSource(p,invalid,{scoped:true}),/inside a loop/);
});
test('all native effect options round trip',()=>{
 const p=project(),source=parseJavaScript(p,'actors','actor',`onStart(() => { ${Array.from({length:8},(_,i)=>`setEffect("${i}", 10);`).join(' ')} });`);
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
});
test('all stop scopes round trip and other-script scopes allow continuation',()=>{
 const p=project(),source=parseJavaScript(p,'actors','actor','onStart(() => { stop("2"); stop("3"); shake(1); stop("0"); }); onClick(() => { stop("1"); });');
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
});
