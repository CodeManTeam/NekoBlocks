const test=require('node:test');
const assert=require('node:assert/strict');
const {parseJavaScript}=require('../src/compiler/javascript-source');
const {compileSource}=require('../src/compiler/source-compiler');
const {decompileEntity}=require('../src/compiler/source-decompiler');
function project(){const workspace=()=>({blocks:{},connections:{},comments:{}});return {variable_order:['v'],variables:{v:{id:'v',name:'v',is_global:true,type:'any',value:0}},broadcasts:{scene:[]},theatre:{actors:{actor:{scene:'scene',block_data_json:workspace()}},scenes:{scene:{block_data_json:workspace()}}}};}
test('mobile controller and device blocks round trip',()=>{
 const p=project();const source=parseJavaScript(p,'actors','actor',`onStart(() => { v = mobileSlope('mobile_1','z'); v = mobileRocker('mobile_2','x'); vibrateMobile('mobile_2'); vibrateTimes(3); vibrateDuration(v); });
 onMobileSlide('mobile_1','left',()=>{v=1;}); onMobileSlope('mobile_2','up',()=>{v=2;}); onMobileButton('mobile_1','keyup','A',()=>{v=3;}); onMobileShake('mobile_2',()=>{v=4;}); onDeviceShake(()=>{v=5;}); onDeviceTilt('right',()=>{v=6;});`);
 const out=compileSource(p,source,{scoped:true});assert.deepEqual(decompileEntity(out,'actors','actor'),source);
 assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(()=>{v=mobileRocker('mobile_1','z');});`),/Invalid mobile/);
 assert.throws(()=>parseJavaScript(p,'actors','actor',`onMobileButton('mobile_1','bad','A',()=>{});`),/Invalid/);
});
test('mobile dropdown options compile and round trip',()=>{
 const p=project(), statements=[];
 for(const mobile of ['mobile_1','mobile_2']) {
  for(const axis of ['x','y','z'])statements.push(`v=mobileSlope('${mobile}','${axis}');`);
  for(const axis of ['x','y'])statements.push(`v=mobileRocker('${mobile}','${axis}');`);
  statements.push(`vibrateMobile('${mobile}');`);
 }
 const hats=[];
 for(const mobile of ['mobile_1','mobile_2']) {
  for(const dir of ['up','down','left','right']) for(const name of ['onMobileSlide','onMobileSlope'])hats.push(`${name}('${mobile}','${dir}',()=>{});`);
  for(const action of ['click','keydown','keyup'])for(const button of ['A','B','X','Y'])hats.push(`onMobileButton('${mobile}','${action}','${button}',()=>{});`);
 }
 for(const dir of ['up','down','left','right'])hats.push(`onDeviceTilt('${dir}',()=>{});`);
 const source=parseJavaScript(p,'actors','actor',`onStart(()=>{${statements.join('')}});${hats.join('')}`);
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
});
