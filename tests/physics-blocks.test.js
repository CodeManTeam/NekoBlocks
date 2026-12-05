const test=require('node:test'),assert=require('node:assert/strict'),{parseJavaScript}=require('../src/compiler/javascript-source'),{compileSource}=require('../src/compiler/source-compiler'),{decompileEntity}=require('../src/compiler/source-decompiler'),specs=require('../src/blocks/physics-specs.json');
const project=()=>({toolbox:{physics:false,physics2:false},variable_order:[],broadcasts:{scene:[]},variables:{},theatre:{actors:{actor:{scene:'scene',block_data_json:{blocks:{},connections:{},comments:{}}}},scenes:{scene:{block_data_json:{blocks:{},connections:{},comments:{}}}}}});
test('physics boxes round trip all block definitions',()=>{const p=project();for(const [name,[block,kind,params,cat]] of Object.entries(specs)){const args=params.map(([type,,options])=>type==='field'?JSON.stringify(options[0]):type==='sprite'?JSON.stringify(block==='physics2_forbid_bump_with'?'__edge':'__self'):'12').join(',');const call=`${name}(${args})`,body=kind==='statement'?`${call};`:`wait(${call});`,source=parseJavaScript(p,'actors','actor',`onStart(() => { ${body} });`),compiled=compileSource(p,source,{scoped:true});assert.equal(compiled.toolbox[cat],true,name);assert.deepEqual(decompileEntity(compiled,'actors','actor'),source,name);}});
test('physics fields reject invalid or foreign actor targets and scene usage',()=>{const p=project();p.theatre.actors.foreign={scene:'other'};assert.throws(()=>parseJavaScript(p,'actors','actor','onStart(() => { physics2ForbidBumpWith("foreign", "false"); });'),/Invalid/);assert.throws(()=>parseJavaScript(p,'actors','actor','onStart(() => { physics2ForbidBumpWith("__self", "false"); });'),/Invalid/);assert.throws(()=>parseJavaScript(p,'scenes','scene','onStart(() => { physics2SetMass(1); });'),/require an actor/);});
test('native gravity angle controller keeps negative value and constraints',()=>{
 const p=project(),source=parseJavaScript(p,'actors','actor','onStart(() => { physicsSetGravity(10, -90); });');
 const workspace=compileSource(p,source,{scoped:true}),blocks=workspace.theatre.actors.actor.block_data_json.blocks;
 const number=Object.values(blocks).find(b=>b.type==='math_number'&&b.fields.NUM==='-90');
 number.type='controller_shadow';number.field_constraints={NUM:{min:-180,max:180,precision:null,mod:true}};
 const restored=decompileEntity(workspace,'actors','actor'),angle=restored.entities[0].scripts[0].body[0].values.dir;
 assert.deepEqual(angle,{type:'controllerNumber',value:-90,constraints:{min:-180,max:180,precision:null,mod:true}});
 const rebuilt=compileSource(p,restored,{scoped:true});
 assert.deepEqual(decompileEntity(rebuilt,'actors','actor'),restored);
});
