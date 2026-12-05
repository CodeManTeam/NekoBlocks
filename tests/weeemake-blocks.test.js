const test=require('node:test');
const assert=require('node:assert/strict');
const {parseJavaScript}=require('../src/compiler/javascript-source');
const {compileSource}=require('../src/compiler/source-compiler');
const {decompileEntity}=require('../src/compiler/source-decompiler');
const {specs}=require('../src/blocks/weeemake-blocks');
function project(){const workspace=()=>({blocks:{},connections:{},comments:{}});return {variable_order:['v'],variables:{v:{id:'v',name:'v',is_global:true,type:'any',value:0}},broadcasts:{scene:[]},theatre:{actors:{actor:{scene:'scene',block_data_json:workspace()}},scenes:{scene:{block_data_json:workspace()}}}};}
test('WeeeMake blocks and every dropdown option compile and round trip',()=>{
 const p=project(),code=[];
 for(const [name,[,fields,inputs,statement,boolean]] of Object.entries(specs)) {
  const defaults=fields.map(([,v])=>v==='color'?'#ff0000':v[0]);
  const cases=[defaults];fields.forEach(([,v],i)=>{if(Array.isArray(v))for(const value of v){const values=[...defaults];values[i]=value;cases.push(values);}});
  for(const values of cases){const call=`${name}(${[...values.map(JSON.stringify),...inputs.map(()=>1)].join(',')})`;code.push(statement?`${call};`:boolean?`if(${call}){v=1;}`:`v=${call};`);}
 }
 const source=parseJavaScript(p,'actors','actor',`onStart(()=>{${code.join('')}});`);
 const out=compileSource(p,source,{scoped:true});
 assert.deepEqual(decompileEntity(out,'actors','actor'),source);
 assert.equal(typeof Object.values(out.theatre.actors.actor.block_data_json.blocks).find(b=>b.type==='buzzer_play_midi').fields.hardware_midi,'number');
 assert.throws(()=>parseJavaScript(p,'actors','actor',`onStart(()=>{weeLed('bad','on');});`),/Invalid/);
});
