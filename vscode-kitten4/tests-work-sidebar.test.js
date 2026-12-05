'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {WorkSidebar}=require('./work-sidebar');

test('stage keeps its preview token when VS Code forwards the local URL',async()=>{
 const messages=[];
 const vscode={Uri:{parse:value=>value},env:{asExternalUri:async()=>new URL('http://127.0.0.1:1234/kitten4/')}};
 const sidebar=new WorkSidebar(vscode,{},()=>{});
 sidebar.view={webview:{postMessage:message=>messages.push(message)}};
 sidebar.project={theatre:{scenes_order:['s'],scenes:{s:{group_order:[]}},groups:{},actors:{}}};
 sidebar.previewProxy={createPreview:()=> 'http://127.0.0.1:1234/kitten4/?__k4preview=secret',releasePreview:()=>{}};
 await sidebar.updateStage();
 assert.equal(new URL(messages[0].url).searchParams.get('__k4preview'),'secret');
});

test('sidebar opens a selected script and adds and removes project costumes',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'kitten-sidebar-'));
 try {
  const input=path.join(root,'source.png');fs.copyFileSync(path.join(__dirname,'../fixtures/feature-showcase/assets/snake.png'),input);
  const initial={version:1,scenes:[{name:'Main',actors:[{name:'Player',file:'actors/player.kitten.js',image:'source.png'}]}]};
  let content=JSON.stringify(initial), opened, picks=0;
  const uri={scheme:'file',fsPath:path.join(root,'work.json')};
  const doc={version:1,getText:()=>content,positionAt:n=>n,save:async()=>true};
  class WorkspaceEdit{replace(_uri,_range,text){this.text=text;}}
  class Range{constructor(a,b){this.a=a;this.b=b;}}
  const vscode={WorkspaceEdit,Range,Uri:{file:p=>({scheme:'file',fsPath:p})},workspace:{openTextDocument:async()=>doc,applyEdit:async e=>{content=e.text;doc.version++;return true;}},window:{showTextDocument:async target=>{opened=target.fsPath},showOpenDialog:async()=>[{scheme:'file',fsPath:input}],showInformationMessage:()=>{},showWarningMessage:async()=>{picks++;return '移除';}}};
  const sidebar=new WorkSidebar(vscode,{},()=>({compileWorkFile:()=>({})}));sidebar.uri=uri;sidebar.view={webview:{postMessage:()=>{}}};
  await sidebar.handle({type:'actor',index:0});assert.equal(opened,path.join(root,'actors/player.kitten.js'));
  await sidebar.handle({type:'addCostume'});let actor=JSON.parse(content).scenes[0].actors[0];assert.equal(actor.costumes.length,2);assert.ok(fs.existsSync(path.join(root,actor.costumes[1].image)));
  const copied=path.join(root,actor.costumes[1].image);await sidebar.handle({type:'removeCostume',index:1});actor=JSON.parse(content).scenes[0].actors[0];assert.equal(actor.costumes.length,1);assert.ok(fs.existsSync(copied));assert.equal(picks,1);
 } finally {fs.rmSync(root,{recursive:true,force:true});}
});

test('new actor writes a script and saves the project manifest',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'kitten-actor-'));
 try {
  let content=JSON.stringify({version:1,scenes:[{name:'Main',actors:[]}]}),saved=false, createdText;
  const uri={scheme:'file',fsPath:path.join(root,'work.json')};
  const doc={version:1,isDirty:false,getText:()=>content,positionAt:n=>n,save:async()=>{saved=true;doc.isDirty=false;return true;}};
  class WorkspaceEdit{replace(_u,_r,text){this.text=text;}createFile(target){this.target=target;}insert(_u,_p,text){this.script=text;}}
  class Range{constructor(a,b){this.a=a;this.b=b;}} class Position{constructor(line,character){this.line=line;this.character=character;}}
  const vscode={WorkspaceEdit,Range,Position,Uri:{file:fsPath=>({scheme:'file',fsPath})},workspace:{fs:{createDirectory:async target=>fs.mkdirSync(target.fsPath,{recursive:true})},openTextDocument:async target=>target.fsPath===uri.fsPath?doc:{isDirty:false},applyEdit:async edit=>{fs.writeFileSync(edit.target.fsPath,edit.script,{flag:'wx'});createdText=edit.script;content=edit.text;doc.version++;doc.isDirty=true;return true;}},window:{showTextDocument:async()=>{},showInputBox:async()=> 'Enemy',showInformationMessage:()=>{},showWarningMessage:()=>{}}};
  const sidebar=new WorkSidebar(vscode,{},()=>({compileWorkFile:()=>({})}));sidebar.uri=uri;sidebar.view={webview:{postMessage:()=>{}}};
  await sidebar.handle({type:'addActor'});
  const actor=JSON.parse(content).scenes[0].actors[0];assert.equal(actor.name,'Enemy');assert.equal(fs.readFileSync(path.join(root,actor.file),'utf8'),createdText);assert.equal(saved,true);
 } finally {fs.rmSync(root,{recursive:true,force:true});}
});
