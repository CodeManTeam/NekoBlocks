const test=require('node:test');const assert=require('node:assert/strict');const {setRuntimeTransparency,inspectRuntimeTransparency}=require('../src/project/runtime-transparency');
const {compileSource}=require('../src/compiler/source-compiler');
const savedWorkspace=require('../fixtures/runtime-transparency-editor-workspace.json');
const id='actor-1';const template={variables:{},theatre:{actors:{[id]:{name:'Actor',block_data_json:{blocks:{},connections:{},comments:{}}}},scenes:{}}};
test('runtime transparency adds, updates, and removes only its independent script',()=>{
 const before=structuredClone(template),a=setRuntimeTransparency(template,'actors',id,50);assert.deepEqual(template,before);assert.equal(inspectRuntimeTransparency(a,'actors',id),50);
 const workspace=a.theatre.actors[id].block_data_json;const count=Object.keys(before.theatre.actors[id].block_data_json.blocks).length;assert.equal(Object.keys(workspace.blocks).length,count+3);
 const b=setRuntimeTransparency(a,'actors',id,80);assert.equal(inspectRuntimeTransparency(b,'actors',id),80);assert.equal(Object.keys(b.theatre.actors[id].block_data_json.blocks).length,count+3);
 const c=setRuntimeTransparency(b,'actors',id,null);assert.equal(inspectRuntimeTransparency(c,'actors',id),null);assert.deepEqual(c,before);
});
test('preserves an existing user startup script and rejects attachments',()=>{
 const p=compileSource(template,{version:1,variables:[],entities:[{kind:'actors',id,scripts:[{event:'start',body:[{type:'setEffect',scope:'1',value:{type:'number',value:30}}]}]}]},{scoped:true});
 const original=structuredClone(p),out=setRuntimeTransparency(p,'actors',id,50),w=out.theatre.actors[id].block_data_json;
 assert.deepEqual(setRuntimeTransparency(out,'actors',id,null),original);
 const generated=Object.keys(w.blocks).filter(k=>!Object.hasOwn(original.theatre.actors[id].block_data_json.blocks,k));
 const userStart=Object.values(original.theatre.actors[id].block_data_json.blocks).find(b=>b.type==='start_on_click').id;
 w.connections[userStart][generated[0]]={type:'next'};
 assert.throws(()=>setRuntimeTransparency(out,'actors',id,null),/connected/);
});
test('reject changed or connected generated script and invalid input without modifying project',()=>{
 const a=setRuntimeTransparency(template,'actors',id,50),w=a.theatre.actors[id].block_data_json;const effect=Object.values(w.blocks).find(b=>b.type==='self_set_effect_2'&&b.fields.scope==='1');effect.disabled=true;const copy=structuredClone(a);assert.throws(()=>setRuntimeTransparency(a,'actors',id,null),/edited/);assert.deepEqual(a,copy);
 for(const value of [-1,101,0.1,'50'])assert.throws(()=>setRuntimeTransparency(template,'actors',id,value));
});
test('scene transparency initialization is independent from an actor with the same ID',()=>{
 const p=structuredClone(template);p.theatre.scenes[id]={name:'Scene',block_data_json:{blocks:{},connections:{},comments:{}}};
 const a=setRuntimeTransparency(p,'actors',id,25),b=setRuntimeTransparency(a,'scenes',id,75);
 assert.equal(inspectRuntimeTransparency(b,'actors',id),25);assert.equal(inspectRuntimeTransparency(b,'scenes',id),75);
 assert.deepEqual(setRuntimeTransparency(b,'scenes',id,null),a);
});
test('recognizes and safely updates or removes a workspace saved by Kitten4',()=>{
 const actorId='85f1720a-30f1-40f9-8b31-c27ce8814ad1';
 const p={variables:{},theatre:{actors:{[actorId]:{block_data_json:structuredClone(savedWorkspace)}},scenes:{}}};
 assert.equal(inspectRuntimeTransparency(p,'actors',actorId),50);
 const updated=setRuntimeTransparency(p,'actors',actorId,75);assert.equal(inspectRuntimeTransparency(updated,'actors',actorId),75);
 assert.deepEqual(setRuntimeTransparency(updated,'actors',actorId,50),p);
 const removed=setRuntimeTransparency(updated,'actors',actorId,null);assert.equal(inspectRuntimeTransparency(removed,'actors',actorId),null);assert.deepEqual(removed.theatre.actors[actorId].block_data_json,{blocks:{},connections:{},comments:{}});
});
