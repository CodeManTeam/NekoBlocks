'use strict';
const vscode = require('vscode');
const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { startProxy } = require('./proxy');
const { restorePreviewAssets } = require('./preview-assets');
const { buildItems, signatureProvider } = require('./completions');
const { manageProject, loadTool } = require('./project-manager');

function editorUrl() {
  let url;
  try { url = new URL(vscode.workspace.getConfiguration('kitten4').get('editorUrl')); } catch { throw new Error('Kitten4 编辑器地址无效'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('编辑器地址必须为 HTTP(S) 地址');
  return url;
}
function checkEditor(url) { return new Promise((resolve, reject) => {
  const request = (url.protocol === 'https:' ? https : http).get(url, { timeout: 5000 }, response => {
    response.resume(); response.statusCode >= 200 && response.statusCode < 400 ? resolve() : reject(new Error(`HTTP ${response.statusCode}`));
  }); request.on('timeout', () => request.destroy(new Error('连接超时'))); request.on('error', reject);
}); }
function escapeAttribute(value) { return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function preserveSnapshot(text,assetSource) { return JSON.stringify(restorePreviewAssets(JSON.parse(text),assetSource)); }
async function editorProxy() { const url=editorUrl(); try { await checkEditor(url); } catch(e) { throw new Error(`无法连接 Kitten4 编辑器：${e.message}。请启动 CodemaoSaver 的 start_kitten4_site.ps1。`); } return startProxy(url.toString()); }
async function setPanelHtml(panel, proxy) {
  const forwarded = await vscode.env.asExternalUri(vscode.Uri.parse(proxy.url));
  const frame = escapeAttribute(forwarded.toString()), origin = escapeAttribute(new URL(forwarded.toString()).origin);
  panel.webview.options = { enableScripts: true };
  panel.webview.html = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; frame-src ${origin}; style-src 'unsafe-inline'"><style>html,body,iframe{width:100%;height:100%;margin:0;border:0;overflow:hidden}</style></head><body><iframe src="${frame}" title="Kitten4 积木编辑器" allow="clipboard-read; clipboard-write; fullscreen"></iframe></body></html>`;
}
class KittenDocument {
  constructor(uri, text) { this.uri=uri; this.text=text; this.original=JSON.parse(text); this.assetSource=this.original; this.panel=null; this.proxy=null; this.pending=new Map(); this.seq=0; this.ready=false; this.applying=false; }
  dispose() { if (this.proxy) this.proxy.server.close(); for(const p of this.pending.values()) p.reject(new Error('编辑器已关闭')); this.pending.clear(); if(this.loadWait){this.loadWait.reject(new Error('编辑器已关闭'));this.loadWait=null;} }
  post(type, data, id) { if (!this.panel || !this.proxy) throw new Error('作品编辑器未打开'); this.proxy.post({type,data,id}); return Promise.resolve(); }
  snapshot() { if (!this.ready) return Promise.reject(new Error('作品尚未加载完成，无法保存或运行')); return new Promise((resolve,reject) => {
    const id=String(++this.seq), timeout=setTimeout(()=>{this.pending.delete(id);reject(new Error('获取编辑器数据超时'));},15000);
    this.pending.set(id,{resolve:value=>{clearTimeout(timeout);try{resolve(JSON.stringify(restorePreviewAssets(JSON.parse(value),this.assetSource)));}catch(error){reject(error);}},reject:error=>{clearTimeout(timeout);reject(error);}}); this.post('snapshot',undefined,id);
  }); }
}
class Provider {
  constructor(context) { this.context=context; this.events=new vscode.EventEmitter(); this.onDidChangeCustomDocument=this.events.event; this.active=null; }
  async openCustomDocument(uri, openContext) { const bytes=await vscode.workspace.fs.readFile(openContext.backupId ? vscode.Uri.parse(openContext.backupId) : uri); const text=Buffer.from(bytes).toString('utf8').replace(/^\uFEFF/, ''); const data=JSON.parse(text); if(!data.theatre || !data.theatre.scenes || !data.theatre.actors) throw new Error('不是完整的 Kitten4 作品'); return new KittenDocument(uri,text); }
  async resolveCustomEditor(document,panel) {
    document.panel=panel; document.proxy=await editorProxy(); this.active=document;
    panel.onDidChangeViewState(e=>{if(e.webviewPanel.active)this.active=document;});
    panel.onDidDispose(()=>{if(this.active===document)this.active=null; document.ready=false; document.panel=null; if(document.loadWait){document.loadWait.reject(new Error('编辑器已关闭'));document.loadWait=null;} if(document.proxy){document.proxy.server.close(); document.proxy=null;}});
    document.proxy.onMessage(message=>{
      if(!document.proxy) return;
      if(message.type==='ready') document.post('load', document.text);
      if(message.type==='loaded') { document.ready=true; document.text=preserveSnapshot(message.data,document.assetSource); document.applying=false; if(document.loadWait){document.loadWait.resolve();document.loadWait=null;} }
      if(message.type==='error') { document.ready=false; if(document.loadWait){document.loadWait.reject(new Error(message.data));document.loadWait=null;} vscode.window.showErrorMessage(`Kitten4：${message.data}`); }
      if(message.type==='snapshot') { const p=document.pending.get(message.data.id); if(p){document.pending.delete(message.data.id);p.resolve(message.data.data);} }
      if(message.type==='change' && document.ready && !document.applying && message.data!==document.text) {
        const preserve=text=>preserveSnapshot(text,document.assetSource);
        const before=preserve(document.text), after=preserve(message.data); if(before===after)return; document.text=after;
        const restore=text=>this.loadDocument(document,text);
        this.events.fire({ document, label:'积木修改', undo:()=>restore(before), redo:()=>restore(after) });
      }
    });
    await setPanelHtml(panel,document.proxy);
  }
  async saveCustomDocument(document) { await this.saveCustomDocumentAs(document,document.uri); }
  async saveCustomDocumentAs(document,destination) { const content=await document.snapshot(); await vscode.workspace.fs.writeFile(destination,Buffer.from(content,'utf8')); document.text=content; }
  async revertCustomDocument(document) { const content=Buffer.from(await vscode.workspace.fs.readFile(document.uri)).toString('utf8'); await this.loadDocument(document,content); }
  async backupCustomDocument(document,context) { const content=document.ready ? await document.snapshot() : document.text; await vscode.workspace.fs.writeFile(context.destination,Buffer.from(content,'utf8')); return {id:context.destination.toString(),delete:()=>vscode.workspace.fs.delete(context.destination)}; }
  async loadDocument(document,text) {
    if(document.loadWait)throw new Error('作品正在加载');
    document.applying=true;document.ready=false;document.text=text;document.assetSource=JSON.parse(text);
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{document.loadWait=null;reject(new Error('作品重新加载超时'));},35000);
      document.loadWait={resolve:()=>{clearTimeout(timer);resolve();},reject:error=>{clearTimeout(timer);reject(error);}};
      try{document.post('load',text);}catch(error){clearTimeout(timer);document.loadWait=null;reject(error);}
    });
  }
  async replaceSnapshot(document,project,expected) {
    if(this.active!==document||!document.ready)throw new Error('作品已关闭或尚未就绪');
    const before=await document.snapshot();if(before!==expected)throw new Error('作品在操作期间发生变化，请重新打开管理界面');
    const after=JSON.stringify(project);if(before===after)return;
    try { await this.loadDocument(document,after); }
    catch(error) { if(document.panel)try{await this.loadDocument(document,before);}catch{} throw error; }
    this.events.fire({document,label:'作品管理',undo:()=>this.loadDocument(document,before),redo:()=>this.loadDocument(document,after)});
  }
  async applySource() {
    const editor=vscode.window.activeTextEditor,doc=this.active;
    if(!editor || !['javascript','kitten4'].includes(editor.document.languageId))throw new Error('请先打开 Kitten4 JavaScript 源码文件');
    if(!doc?.ready)throw new Error('请先打开并加载一个 Kitten4 作品');
    const original=await doc.snapshot(), project=JSON.parse(original), assets=loadTool(vscode,'project-assets').listAssets(project);
    const choices=assets.scenes.flatMap(scene=>[{label:`$(device-desktop) ${scene.screenName||scene.name}`,description:scene.id,kind:'scenes',id:scene.id},...scene.actors.map(actor=>({label:`$(person) ${actor.name}`,description:`${scene.screenName||scene.name} · ${actor.id}`,kind:'actors',id:actor.id}))]);
    const target=await vscode.window.showQuickPick(choices,{placeHolder:'选择要替换全部脚本的角色或屏幕',matchOnDescription:true});if(!target)return;
    const source=loadTool(vscode,'javascript-source').parseJavaScript(project,target.kind,target.id,editor.document.getText());
    const updated=loadTool(vscode,'source-compiler').compileSource(project,source,{scoped:true});
    await this.replaceSnapshot(doc,updated,original);
    vscode.window.showInformationMessage(`已更新 ${target.label} 的积木，保存作品后写入文件。`);
  }
  async run() {
    const doc=this.active; if(!doc || !doc.proxy) throw new Error('请先打开一个 Kitten4 作品');
    const snapshot=restorePreviewAssets(JSON.parse(await doc.snapshot()), doc.original); const url=doc.proxy.createPreview(JSON.stringify(snapshot));
    const candidates=[process.env['ProgramFiles(x86)'],process.env.ProgramFiles,process.env.LOCALAPPDATA].filter(Boolean).map(p=>path.join(p,'Microsoft','Edge','Application','msedge.exe'));
    const edge=candidates.find(p=>fs.existsSync(p));
    if(process.platform==='win32' && edge) { const child=spawn(edge,[`--app=${url}`,'--new-window','--window-size=900,760'],{detached:true,stdio:'ignore',windowsHide:false}); child.on('error', error => vscode.window.showErrorMessage(`无法打开预览：${error.message}`)); child.unref(); }
    else await vscode.env.openExternal(vscode.Uri.parse(url));
  }
}
function activate(context) {
  const provider=new Provider(context);
  context.subscriptions.push(vscode.languages.registerCompletionItemProvider([{language:'kitten4',scheme:'file'},{language:'kitten4',scheme:'untitled'}],{provideCompletionItems:()=>buildItems(vscode)}));
  context.subscriptions.push(vscode.languages.registerSignatureHelpProvider([{language:'kitten4',scheme:'file'},{language:'kitten4',scheme:'untitled'}],signatureProvider(vscode),'(',','));
  context.subscriptions.push(vscode.window.registerCustomEditorProvider('kitten4.project',provider,{webviewOptions:{retainContextWhenHidden:true},supportsMultipleEditorsPerDocument:false}));
  context.subscriptions.push(vscode.commands.registerCommand('kitten4.run',async()=>{try{await provider.run();}catch(e){vscode.window.showErrorMessage(e.message);}}));
  context.subscriptions.push(vscode.commands.registerCommand('kitten4.manageProject',async()=>{try{await manageProject(vscode,provider);}catch(e){vscode.window.showErrorMessage(`Kitten4：${e.message}`);}}));
  context.subscriptions.push(vscode.commands.registerCommand('kitten4.applySource',async()=>{try{await provider.applySource();}catch(e){vscode.window.showErrorMessage(`Kitten4：${e.message}`);}}));
  context.subscriptions.push(vscode.commands.registerCommand('kitten4.openProject',async()=>{const files=await vscode.window.showOpenDialog({canSelectMany:false,filters:{'Kitten4 作品':['bcm4','bcm']}});if(files?.[0])await vscode.commands.executeCommand('vscode.openWith',files[0],'kitten4.project');}));
}
module.exports={activate,deactivate(){},Provider,preserveSnapshot};
