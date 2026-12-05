const test=require('node:test');
const assert=require('node:assert/strict');
const {parseJavaScript}=require('../src/compiler/javascript-source');
const {compileSource}=require('../src/compiler/source-compiler');
const {decompileEntity}=require('../src/compiler/source-decompiler');
function project(){const workspace=()=>({blocks:{},connections:{},comments:{}});return {variable_order:['v'],variables:{v:{id:'v',name:'v',is_global:true,type:'any',value:0}},broadcasts:{scene:[]},theatre:{actors:{actor:{scene:'scene',block_data_json:workspace()}},scenes:{scene:{block_data_json:workspace()}}}};}
test('translation and voice blocks validate options and round trip',()=>{
 const p=project(), code=[];
 for(const lang of ['english','chinese','classical_chinese','french','spanish','japanese'])code.push(`translateText('${lang}','你好'); v=translatedText('${lang}',v);`);
 for(const lang of ['zh-hans','en'])code.push(`recognizeVoice('${lang}'); askVoice('${lang}','问题');`);
 code.push('v=voiceAnswer();');
 const source=parseJavaScript(p,'actors','actor',`onStart(()=>{${code.join('')}});`);
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
 assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(()=>{recognizeVoice('french');});`),/Invalid/);
});
test('prototype property names are not extension APIs',()=>{
 const p=project();
 for(const name of ['toString','constructor','valueOf','hasOwnProperty']) {
  assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(()=>{v=${name}();});`),/Unsupported expression/);
  assert.throws(()=>parseJavaScript(p,'actors','actor',`${name}(()=>{});`),/Expected onStart/);
  const source={version:1,variables:[{id:'v',name:'v',global:true,initial:0}],entities:[{kind:'actors',id:'actor',scripts:[{event:'start',body:[{type:'set',name:'v',value:{type:name}}]}]}]};
  assert.throws(()=>compileSource(p,source,{scoped:true}),/Unsupported expression/);
 }
});
