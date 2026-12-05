const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {applyProperties,exportProperties,describeProperties}=require('../src/project/project-properties');
function project(){return {size:{width:960,height:720,extra:'keep'},theatre:{actors:{a:{id:'a',name:'Actor',x:0,y:0,scale:100,rotation:0,rotation_type:0,visible:true,draggable:false,lock:false,unknown:{keep:true}}},scenes:{s:{id:'s',name:'Background',screen_name:'Screen',x:0,y:0,scale:100,rotation:0,rotation_type:0,visible:true,draggable:false}}},variables:{v:{id:'v',name:'score',type:'any',is_global:true,value:0,visible:false,theme:'common',scale:1,position:{x:0,y:0},offset:{x:0,y:0},unknown:7},l:{id:'l',name:'list',type:'list',is_global:false,current_entity:'a',value:[],visible:false,theme:'common',scale:1,position:{x:0,y:0},offset:{x:0,y:0}}},other:{retain:'yes'}};}
test('export and partial patch preserve unrelated content and source',()=>{
 const p=project(),before=structuredClone(p);assert.deepEqual(applyProperties(p,exportProperties(p)),p);
 const out=applyProperties(p,{version:1,size:{width:640},entities:[{kind:'actors',id:'a',x:20,rotation:Math.PI/2,visible:false}],variables:[{id:'v',value:'ready',visible:true,theme:'score',position:{x:12,y:-30}},{id:'l',value:[1,'two',false]}]});
 assert.deepEqual(p,before);assert.equal(out.size.width,640);assert.equal(out.size.extra,'keep');assert.equal(out.theatre.actors.a.x,20);assert.equal(out.theatre.actors.a.unknown.keep,true);assert.equal(out.variables.v.unknown,7);assert.deepEqual(out.variables.l.value,[1,'two',false]);assert.equal(out.other.retain,'yes');
});
test('monitor coordinate edits retain extra metadata on position and offset',()=>{
 const p=project();p.variables.v.position={x:1,y:2,anchor:'preserve'};p.variables.v.offset={x:3,y:4,extra:{retain:true}};
 const manifest=exportProperties(p),v=manifest.variables.find(item=>item.id==='v');
 assert.deepEqual(v.position,{x:1,y:2});assert.deepEqual(v.offset,{x:3,y:4});assert.deepEqual(applyProperties(p,manifest),p);
 const out=applyProperties(p,{version:1,variables:[{id:'v',position:{x:10,y:20},offset:{x:30,y:40}}]});
 assert.deepEqual(out.variables.v.position,{x:10,y:20,anchor:'preserve'});assert.deepEqual(out.variables.v.offset,{x:30,y:40,extra:{retain:true}});assert.equal(p.variables.v.position.x,1);
});
test('form descriptors provide bounds, names, scopes and isolated values',()=>{
 const p=project(),d=describeProperties(p),local=d.variables.find(v=>v.id==='l');
 assert.equal(d.schema.entity.rotation.unit,'radians');assert.deepEqual(d.schema.variable.theme.enum,['common','score','pure']);
 assert.equal(d.schema.variable.value.maxItems,100000);assert.deepEqual(d.schema.variable.value.scalarTypes,['string','number','boolean','null']);
 assert.equal(local.name,'list');assert.equal(local.type,'list');assert.equal(local.global,false);assert.equal(local.entityId,'a');
 local.properties.value.push(9);assert.deepEqual(p.variables.l.value,[]);
});
test('CLI never overwrites files and leaves no output on invalid patches',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kitten-properties-'));
 try{
  const template=path.join(dir,'template.bcm4'),patch=path.join(dir,'patch.json'),result=path.join(dir,'result.bcm4');
  fs.writeFileSync(template,JSON.stringify(project()));fs.writeFileSync(patch,JSON.stringify({version:1,size:{width:0}}));
  const run=(...args)=>spawnSync(process.execPath,[path.join(__dirname,'../src/cli/project-properties-cli.js'),...args],{encoding:'utf8'});
  assert.notEqual(run('apply',template,patch,result).status,0);assert.equal(fs.existsSync(result),false);
  fs.writeFileSync(result,'keep');assert.notEqual(run('export',template,result).status,0);assert.equal(fs.readFileSync(result,'utf8'),'keep');
  assert.notEqual(run('export',template,template).status,0);assert.deepEqual(JSON.parse(fs.readFileSync(template,'utf8')),project());
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('reject malformed metadata, unknown IDs and invalid values atomically',()=>{
 const p=project(),before=structuredClone(p);
 for(const patch of [
  {version:1,size:{width:0}}, {version:1,size:{width:1.5}}, {version:1,size:{unknown:1}},
  {version:1,entities:[{kind:'actors',id:'missing',x:1}]}, {version:1,entities:[{kind:'actors',id:'a',rotation_type:3}]},
  {version:1,entities:[{kind:'actors',id:'a',screen_name:'wrong'}]}, {version:1,entities:[{kind:'actors',id:'a',x:1},{kind:'actors',id:'a',x:2}]},
  {version:1,variables:[{id:'v',value:[]}]},{version:1,variables:[{id:'l',value:[{}]}]},
  {version:1,variables:[{id:'v',theme:'bad'}]},{version:1,variables:[{id:'v',position:{x:0}}]},
  {version:1,variables:[{id:'__proto__',value:3}]},{version:1,variables:[{id:'v',scale:Infinity}]}
 ]){assert.throws(()=>applyProperties(p,patch));assert.deepEqual(p,before);}
});
