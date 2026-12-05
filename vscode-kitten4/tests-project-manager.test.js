'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {manageProject}=require('./project-manager');
function fixture(){return {variables:{},broadcasts:{s:[]},theatre:{scenes_order:['s'],scenes:{s:{id:'s',name:'scene',screen_name:'屏幕',styles:['bg'],current_style_id:'bg',group_order:['g']}},actors:{a:{id:'a',name:'角色',scene:'s',styles:['style'],current_style_id:'style',block_data_json:{blocks:{},connections:{},comments:{}}}},groups:{g:{id:'g',scene:'s',actors:['a'],is_group:false}},styles:{bg:{id:'bg',name:'背景'},style:{id:'style',name:'造型'}}}};}
function setup(project,selectors,inputs=[]){
 const original=JSON.stringify(project),doc={ready:true,snapshot:async()=>original},calls=[];
 const vscode={workspace:{getConfiguration:()=>({get:()=>''}),workspaceFolders:[]},window:{showQuickPick:async items=>{const choose=selectors.shift();return items.find(choose);},showInputBox:async()=>inputs.shift()}};
 const provider={active:doc,replaceSnapshot:async(d,result,expected)=>calls.push({d,result,expected})};return {vscode,provider,calls,original};
}
test('manager edits actor name through the property API without mutating input',async()=>{
 const p=fixture(),s=setup(p,[x=>!!x.scene,x=>x.entity?.id==='a',x=>x.id==='name'],['新角色']);
 await manageProject(s.vscode,s.provider);assert.equal(s.calls[0].result.theatre.actors.a.name,'新角色');assert.equal(p.theatre.actors.a.name,'角色');assert.equal(s.calls[0].expected,s.original);
});
test('manager creates actor from scene template with empty scripts',async()=>{
 const p=fixture(),s=setup(p,[x=>!!x.scene,x=>x.action==='addActor',x=>x.actor?.id==='a'],['新角色']);
 await manageProject(s.vscode,s.provider);const result=s.calls[0].result,actor=Object.values(result.theatre.actors).find(x=>x.name==='新角色');
 assert.ok(actor);assert.notEqual(actor.id,'a');assert.deepEqual(actor.block_data_json.blocks,{});
});
test('cancelled operation does not update project',async()=>{
 const s=setup(fixture(),[x=>!!x.scene,x=>x.entity?.id==='a',x=>x.id==='name'],[undefined]);await manageProject(s.vscode,s.provider);assert.equal(s.calls.length,0);
});
test('manager renames an existing costume',async()=>{
 const p=fixture(),s=setup(p,[x=>!!x.scene,x=>x.entity?.id==='a',x=>x.id==='renameStyle',x=>x.styleId==='style'],['新造型']);
 await manageProject(s.vscode,s.provider);assert.equal(s.calls[0].result.theatre.styles.style.name,'新造型');assert.equal(p.theatre.styles.style.name,'造型');
});
test('manager replaces a costume image through a selected PNG',async()=>{
 const p=fixture(),s=setup(p,[x=>!!x.scene,x=>x.entity?.id==='a',x=>x.id==='replaceStyleImage',x=>x.styleId==='style']);
 s.vscode.window.showOpenDialog=async()=>[{fsPath:'new.png'}];s.vscode.workspace.fs={readFile:async()=>Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAADklEQVR4nGP4z8DwHwQBEPgD/U6VwW8AAAAASUVORK5CYII=','base64')};
 await manageProject(s.vscode,s.provider);assert.equal(s.calls[0].result.theatre.styles.style.id,'style');assert.match(s.calls[0].result.theatre.styles.style.url,/^data:image\/png;base64,/);assert.equal(p.theatre.styles.style.url,undefined);
});
test('manager edits a list initial value with JSON',async()=>{
 const p=fixture();p.variables.list={id:'list',name:'清单',type:'list',is_global:true,value:[1]};
 const s=setup(p,[x=>x.action==='variables',x=>x.variable?.id==='list',x=>x.label==='value'],['[3,7]']);
 await manageProject(s.vscode,s.provider);assert.deepEqual(s.calls[0].result.variables.list.value,[3,7]);assert.deepEqual(p.variables.list.value,[1]);
});
test('manager sets and removes runtime transparency without modifying the original',async()=>{
 const api=require('../src/project/runtime-transparency'),p=fixture();
 const select=[x=>!!x.scene,x=>x.entity?.id==='a',x=>x.id==='runtimeTransparency'];
 const s=setup(p,[...select],['50']);await manageProject(s.vscode,s.provider);
 assert.equal(api.inspectRuntimeTransparency(s.calls[0].result,'actors','a'),50);
 assert.equal(api.inspectRuntimeTransparency(p,'actors','a'),null);
 const removed=setup(s.calls[0].result,[...select],['']);await manageProject(removed.vscode,removed.provider);
 assert.equal(api.inspectRuntimeTransparency(removed.calls[0].result,'actors','a'),null);
});
test('manager copies existing MIDI or video from a selected project',async()=>{
 const source={midimusic:[['m',{id:'m',name:'乐曲',data:{header:{},tracks:[]}}]],midi_order:['m'],theatre:{videos:{v:{id:'v',name:'视频',url:'https://example.com/v.mp4',width:20,height:10}}}};
 for(const kind of ['midi','video']){
  const p=fixture();p.midimusic=[];p.midi_order=[];p.theatre.videos={};
  const s=setup(p,[x=>x.action==='copyMedia',x=>x.id===kind,x=>x.id===(kind==='midi'?'m':'v')]);
  s.vscode.window.showOpenDialog=async()=>[{fsPath:'source.bcm4'}];s.vscode.workspace.fs={readFile:async()=>Buffer.from(JSON.stringify(source))};
  await manageProject(s.vscode,s.provider);
  if(kind==='midi')assert.equal(s.calls[0].result.midimusic[0][0],'m');
  else assert.equal(s.calls[0].result.theatre.videos.v.url,source.theatre.videos.v.url);
 }
});
test('manager imports a selected MIDI file into the project',async()=>{
 const p=fixture();p.midimusic=[];p.midi_order=[];
 const s=setup(p,[x=>x.action==='importMidi']);
 s.vscode.window.showOpenDialog=async()=>[{fsPath:'song.mid'}];
 s.vscode.workspace.fs={readFile:async()=>Buffer.from('4d546864000000060000000101e04d54726b0000001400ff510307a12000903c648360803c0000ff2f00','hex')};
 await manageProject(s.vscode,s.provider);
 assert.equal(s.calls[0].result.midimusic[0][1].name,'song');assert.equal(p.midimusic.length,0);
});
