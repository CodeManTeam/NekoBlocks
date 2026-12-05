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
