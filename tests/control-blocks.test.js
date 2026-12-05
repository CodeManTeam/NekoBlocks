const test=require('node:test');
const assert=require('node:assert/strict');
const {parseJavaScript}=require('../src/compiler/javascript-source');
const {compileSource}=require('../src/compiler/source-compiler');
const {decompileEntity}=require('../src/compiler/source-decompiler');
const p=()=>({variable_order:['v'],broadcasts:{scene:[]},variables:{v:{id:'v',name:'v',is_global:true,type:'any',value:0}},theatre:{actors:{actor:{scene:'scene',block_data_json:{blocks:{},connections:{},comments:{}}}},scenes:{scene:{block_data_json:{blocks:{},connections:{},comments:{}}}}}});
test('wait until and repeat until preserve conditions and statements',()=>{
 const project=p(),source=parseJavaScript(project,'actors','actor','onStart(() => { waitUntil(v > 0); repeatUntil(v > 10, () => { v += 1; }); });');
 assert.deepEqual(decompileEntity(compileSource(project,source,{scoped:true}),'actors','actor'),source);
 assert.throws(()=>parseJavaScript(project,'actors','actor','onStart(() => { waitUntil(1); });'),/Conditions require/);
 const compiled=compileSource(project,source,{scoped:true}),ws=compiled.theatre.actors.actor.block_data_json;
 const loop=Object.keys(ws.blocks).find(id=>ws.blocks[id].type==='repeat_forever_until');
 Object.values(ws.connections[loop]).find(c=>c.input_name==='DO').input_type='value';
 assert.throws(()=>decompileEntity(compiled,'actors','actor'),/invalid repeat_forever_until schema/);
});
test('warp restrictions remain in nested extension bodies',()=>{
 const project=p(),source=parseJavaScript(project,'actors','actor','onStart(() => { warp(() => { repeatUntil(v > 10, () => { cameraOn(); }); }); });');
 assert.throws(()=>compileSource(project,source,{scoped:true}),/cannot be used inside warp/);
});
test('condition event preserves condition and body',()=>{
 const project=p(),source=parseJavaScript(project,'actors','actor','onCondition(v > 10, () => { v += 1; });');
 assert.deepEqual(decompileEntity(compileSource(project,source,{scoped:true}),'actors','actor'),source);
 assert.throws(()=>parseJavaScript(project,'actors','actor','onCondition(1, () => {});'),/Conditions require/);
});
test('group activation event preserves its next statement',()=>{
 const project=p(),source=parseJavaScript(project,'actors','actor','onGroupActivated(() => { v += 1; });');
 assert.deepEqual(decompileEntity(compileSource(project,source,{scoped:true}),'actors','actor'),source);
});
