'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module');
const realLoad=Module._load;
class EventEmitter { constructor(){this.event=()=>{};this.events=[];} fire(e){this.events.push(e);} }
const vscode={EventEmitter};
Module._load=function(name,...args){return name==='vscode'?vscode:realLoad.call(this,name,...args);};
const {Provider,preserveSnapshot}=require('./extension');Module._load=realLoad;
test('restored serializer snapshots compare equal and retain original asset URLs',()=>{
 const original={theatre:{styles:{a:{id:'a',name:'a',url:'data:image/png;base64,AA=='}}},audio:{}};
 const snapshot=structuredClone(original);delete snapshot.theatre.styles.a.url;
 assert.equal(preserveSnapshot(JSON.stringify(snapshot),original),JSON.stringify(original));
});
test('snapshot mutation checks concurrent changes and supports undo and redo',async()=>{
 const p=new Provider({}),doc={ready:true,snapshot:async()=>'{"value":1}'};p.active=doc;const loaded=[];
 p.loadDocument=async(_,text)=>{loaded.push(text);};
 await p.replaceSnapshot(doc,{value:2},'{"value":1}');
 assert.deepEqual(loaded,['{"value":2}']);assert.equal(p.events.events.length,1);
 await p.events.events[0].undo();await p.events.events[0].redo();assert.deepEqual(loaded,['{"value":2}','{"value":1}','{"value":2}']);
 await assert.rejects(()=>p.replaceSnapshot(doc,{value:3},'{"value":0}'),/发生变化/);
});
test('source application compiles selected actor and preserves the snapshot for concurrency checks',async()=>{
 const actor={id:'a',name:'角色',scene:'s',styles:['costume'],current_style_id:'costume',block_data_json:{blocks:{},connections:{},comments:{}}};
 const project={variable_order:[],variables:{},broadcasts:{s:[]},theatre:{scenes_order:['s'],scenes:{s:{id:'s',name:'屏幕',screen_name:'屏幕',styles:['bg'],current_style_id:'bg',group_order:['g'],block_data_json:{blocks:{},connections:{},comments:{}}}},actors:{a:actor},groups:{g:{id:'g',scene:'s',actors:['a']}},styles:{costume:{id:'costume'},bg:{id:'bg'}}}};
 const original=JSON.stringify(project),p=new Provider({});p.active={ready:true,snapshot:async()=>original};let replaced;
 p.replaceSnapshot=async(doc,result,expected)=>{replaced={doc,result,expected};};
 vscode.workspace={getConfiguration:()=>({get:()=>''}),workspaceFolders:[]};
 vscode.window={activeTextEditor:{document:{languageId:'kitten4',getText:()=> 'onStart(() => { changeX(10); });'}},showQuickPick:async items=>items.find(i=>i.id==='a'),showInformationMessage:()=>{}};
 await p.applySource();assert.equal(replaced.expected,original);assert.ok(Object.values(replaced.result.theatre.actors.a.block_data_json.blocks).some(b=>b.type==='self_change_coordinate'));
});
test('source preview compiles a temporary copy, caches target and rejects concurrent edits',async()=>{
 const empty=()=>({blocks:{},connections:{},comments:{}}),actor={id:'a',name:'角色',scene:'s',styles:['costume'],current_style_id:'costume',block_data_json:empty()};
 const project={variable_order:[],variables:{},broadcasts:{s:[]},theatre:{scenes_order:['s'],scenes:{s:{id:'s',name:'屏幕',styles:['bg'],current_style_id:'bg',group_order:['g'],block_data_json:empty()}},actors:{a:actor},groups:{g:{id:'g',scene:'s',actors:['a']}},styles:{costume:{id:'costume'},bg:{id:'bg'}}}};
 let text='onStart(() => { changeX(10); });',snapshot=JSON.stringify(project),picks=0,previews=[];
 const p=new Provider({});p.active={ready:true,proxy:{},snapshot:async()=>snapshot};p.openPreview=async(doc,value)=>previews.push(value);
 vscode.workspace={getConfiguration:()=>({get:()=>''}),workspaceFolders:[]};
 const document={languageId:'kitten4',uri:{toString:()=>'/source.kitten.js'},getText:()=>text};
 vscode.window={activeTextEditor:{document},showQuickPick:async items=>{picks++;return items.find(i=>i.id==='a');},showInformationMessage:()=>{}};
 await p.runSource();await p.runSource();assert.equal(picks,1);assert.equal(previews.length,2);assert.deepEqual(project.theatre.actors.a.block_data_json,empty());
 assert.ok(Object.values(previews[0].theatre.actors.a.block_data_json.blocks).some(b=>b.type==='self_change_coordinate'));
 await p.runSource(true);assert.equal(picks,2);
 vscode.window.showQuickPick=async items=>{text='onStart(() => {});';return items.find(i=>i.id==='a');};
 await assert.rejects(()=>p.runSource(true),/发生变化/);assert.equal(previews.length,3);
 vscode.window.showQuickPick=async()=>undefined;await p.runSource(true);assert.equal(previews.length,3);
 let release,started;const pendingStarted=new Promise(resolve=>started=resolve);let calls=0;
 p.active.snapshot=async()=>{if(++calls===1)return snapshot;started();return new Promise(resolve=>release=resolve);};
 vscode.window.showQuickPick=async items=>items.find(i=>i.id==='a');
 const pending=p.runSource(true);await pendingStarted;document.isClosed=true;release(snapshot);
 await assert.rejects(pending,/发生变化/);assert.equal(previews.length,3);
});
test('work preview builds all entities and rejects unsaved input',async()=>{
 const path=require('node:path'),work=path.resolve(__dirname,'../fixtures/workflow-example/work.json');
 const p=new Provider({});let preview;
 p.openWorkPreview=async project=>{preview=project;};
 const uri={scheme:'file',fsPath:work};
 vscode.workspace={getConfiguration:()=>({get:()=>''}),workspaceFolders:[],textDocuments:[]};
 vscode.window={activeTextEditor:{document:{uri}},showInformationMessage:()=>{}};
 await p.runWork();
 const actors=Object.values(preview.theatre.actors);
 assert.deepEqual(actors.map(a=>a.name),['Player','Item']);
 assert.ok(Object.values(actors[0].block_data_json.blocks).some(b=>b.type==='lists_replace'));
 assert.ok(Object.values(actors[1].block_data_json.blocks).some(b=>b.type==='variables_set'));
 vscode.workspace.textDocuments=[{uri:{scheme:'file',fsPath:path.join(path.dirname(work),'actors','player.kitten.js')},isDirty:true}];
 await assert.rejects(()=>p.runWork(),/请先保存项目文件/);
});
test('actor source runs its work project and exports the compiled project',async()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
 const work=path.resolve(__dirname,'../fixtures/workflow-example/work.json');
 const source=path.join(path.dirname(work),'actors','player.kitten.js');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kitten-export-'));
 try {
  const output=path.join(dir,'work.bcm4'), p=new Provider({}); let preview;
  p.openWorkPreview=async value=>{preview=value;};
  vscode.Uri={file:fsPath=>({scheme:'file',fsPath})};
  vscode.workspace={getConfiguration:()=>({get:()=>''}),workspaceFolders:[],textDocuments:[]};
  vscode.window={activeTextEditor:{document:{uri:{scheme:'file',fsPath:source}}},showInformationMessage:()=>{},showSaveDialog:async()=>({scheme:'file',fsPath:output}),showWarningMessage:async()=> '覆盖'};
  await p.runSource(); assert.equal(Object.keys(preview.theatre.actors).length,2);
  await p.exportWork(); assert.equal(Object.keys(JSON.parse(fs.readFileSync(output,'utf8')).theatre.actors).length,2);
  await p.exportWork(); assert.equal(Object.keys(JSON.parse(fs.readFileSync(output,'utf8')).theatre.actors).length,2);
 } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
