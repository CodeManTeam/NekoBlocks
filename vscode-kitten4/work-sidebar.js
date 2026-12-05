'use strict';
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { compileSaved } = require('./work-manager');

class WorkSidebar {
  constructor(vscode, provider, loadTool) {
    this.vscode = vscode;
    this.provider = provider;
    this.loadTool = loadTool;
    this.scene = 0;
    this.actor = null;
    this.costume = 0;
  }
  resolveWebviewView(view) {
    this.view = view;
    view.webview.options = { enableScripts: true };
    view.webview.html = this.html(view.webview);
    view.webview.onDidReceiveMessage((message) =>
      this.handle(message).catch((error) =>
        this.vscode.window.showErrorMessage(`Kitten4：${error.message}`),
      ),
    );
    this.render();
  }
  async show(uri, project) {
    this.uri = uri;
    this.previewProxy = this.provider.workProxy;
    this.project = project;
    this.scene = 0;
    this.actor = null;
    this.costume = 0;
    await this.vscode.commands.executeCommand('kitten4.workSidebar.focus');
    await this.render();
    await this.updateStage();
  }
  async showStandalone(proxy, project, runUri) {
    this.uri = null;
    this.runUri = runUri || null;
    this.previewProxy = proxy;
    this.project = project;
    this.scene = 0;
    this.actor = null;
    this.costume = 0;
    await this.vscode.commands.executeCommand('kitten4.workSidebar.focus');
    await this.render();
    await this.updateStage();
  }
  async document() {
    if (!this.uri) throw new Error('请先运行一个 work.json 项目');
    const doc = await this.vscode.workspace.openTextDocument(this.uri);
    let config;
    try {
      config = JSON.parse(doc.getText().replace(/^\uFEFF/, ''));
    } catch {
      throw new Error('work.json 无法解析');
    }
    if (!Array.isArray(config.scenes)) throw new Error('work.json 缺少场景');
    return { doc, config, version: doc.version };
  }
  image(file) {
    if (!file || !this.uri) return '';
    try {
      const p = path.resolve(path.dirname(this.uri.fsPath), file),
        stat = fs.statSync(p);
      if (stat.size > 5 * 1024 * 1024) return '';
      return 'data:image/png;base64,' + fs.readFileSync(p).toString('base64');
    } catch {
      return '';
    }
  }
  async render() {
    if (!this.view) return;
    if (!this.uri) {
      if (this.project) this.view.webview.postMessage({ type: 'standalone' });
      return;
    }
    const { config } = await this.document();
    if (this.scene >= config.scenes.length) this.scene = 0;
    const scene = config.scenes[this.scene];
    if (!scene) return;
    if (
      this.actor !== null &&
      (!scene.actors || this.actor >= scene.actors.length)
    )
      this.actor = null;
    const actor = this.actor === null ? null : scene.actors[this.actor];
    const costumes =
      actor?.costumes ||
      (actor?.image ? [{ name: '造型 1', image: actor.image }] : []);
    this.view.webview.postMessage({
      type: 'state',
      scenes: config.scenes.map((s) => ({ name: s.name })),
      scene: this.scene,
      actor: this.actor,
      costume: this.costume,
      actors: (scene.actors || []).map((a) => ({
        name: a.name,
        image: this.image(a.costumes?.[0]?.image || a.image),
      })),
      costumes: costumes.map((c) => ({
        name: c.name,
        image: this.image(c.image),
      })),
      background: this.image(scene.image),
    });
  }
  async updateStage() {
    if (!this.view || !this.project || !this.previewProxy) return;
    const proxy = this.previewProxy;
    const project = structuredClone(this.project),
      order = project.theatre.scenes_order;
    if (order[this.scene]) {
      const id = order.splice(this.scene, 1)[0];
      order.unshift(id);
    }
    const scene = project.theatre.scenes[order[0]];
    const actorIds = (scene?.group_order || []).flatMap(
      (id) => project.theatre.groups[id]?.actors || [],
    );
    const actor = project.theatre.actors[actorIds[this.actor]];
    if (actor?.styles?.[this.costume])
      actor.current_style_id = actor.styles[this.costume];
    const generation = (this.stageGeneration = (this.stageGeneration || 0) + 1);
    const url = proxy.createPreview(JSON.stringify(project));
    let forwarded;
    try {
      forwarded = await this.vscode.env.asExternalUri(
        this.vscode.Uri.parse(url),
      );
    } catch (error) {
      proxy.releasePreview(url);
      throw error;
    }
    if (generation !== this.stageGeneration) {
      proxy.releasePreview(url);
      return;
    }
    if (this.previewUrl) this.previewOwner.releasePreview(this.previewUrl);
    this.previewUrl = url;
    this.previewOwner = proxy;
    const forwardedUrl = new URL(forwarded.toString());
    forwardedUrl.searchParams.set('__k4preview', new URL(url).searchParams.get('__k4preview'));
    this.view.webview.postMessage({ type: 'stage', url: forwardedUrl.toString() });
  }
  async saveEdit(doc, version, config, extra, createdUri) {
    if (doc.version !== version || doc.isDirty)
      throw new Error('请先保存 work.json 并重试');
    const edit = new this.vscode.WorkspaceEdit();
    if (extra) extra(edit);
    edit.replace(
      this.uri,
      new this.vscode.Range(
        doc.positionAt(0),
        doc.positionAt(doc.getText().length),
      ),
      JSON.stringify(config, null, 2) + '\n',
    );
    if (!(await this.vscode.workspace.applyEdit(edit)))
      throw new Error('无法更新项目文件');
    if (createdUri) {
      const created = await this.vscode.workspace.openTextDocument(createdUri);
      if (created.isDirty && !(await created.save()))
        throw new Error('角色脚本未能保存；请保存后重试');
    }
    if (!(await doc.save()))
      throw new Error('work.json 未能保存；请保存后重试');
    await this.render();
    try {
      this.project = compileSaved(this.vscode, this.loadTool, this.uri);
      await this.updateStage();
    } catch (error) {
      this.vscode.window.showWarningMessage(
        `项目已保存，但舞台未刷新：${error.message}`,
      );
    }
    this.vscode.window.showInformationMessage('项目文件已更新。');
  }
  async handle(message) {
    if (!message || typeof message.type !== 'string') return;
    if (message.type === 'ready') {
      await this.render();
      await this.updateStage();
      return;
    }
    if (message.type === 'run') {
      if (this.uri) return this.provider.runWorkFromUri(this.uri);
      if (this.runUri) return this.provider.runWorkFromUri(this.runUri);
      return this.provider.run();
    }
    const { doc, config, version } = await this.document();
    if (message.type === 'scene') {
      if (!Number.isInteger(message.index) || !config.scenes[message.index])
        return;
      this.scene = message.index;
      this.actor = null;
      this.costume = 0;
      await this.render();
      return this.updateStage();
    }
    const scene = config.scenes[this.scene];
    if (!scene || !Array.isArray(scene.actors)) throw new Error('无效场景');
    if (message.type === 'actor') {
      if (!Number.isInteger(message.index) || !scene.actors[message.index])
        return;
      this.actor = message.index;
      this.costume = 0;
      await this.render();
      await this.updateStage();
      const file = scene.actors[message.index].file;
      if (file)
        await this.vscode.window.showTextDocument(
          this.vscode.Uri.file(
            path.resolve(path.dirname(this.uri.fsPath), file),
          ),
          { preview: false },
        );
      return;
    }
    if (message.type === 'costume') {
      const selected = scene.actors[this.actor];
      const list =
        selected?.costumes ||
        (selected?.image ? [{ image: selected.image }] : []);
      if (!Number.isInteger(message.index) || !list[message.index]) return;
      this.costume = message.index;
      await this.render();
      return this.updateStage();
    }
    if (doc.isDirty) throw new Error('请先保存 work.json 再修改项目');
    if (message.type === 'addActor') {
      const name = await this.vscode.window.showInputBox({
        prompt: '新角色名称',
        validateInput: (value) =>
          !value.trim()
            ? '请输入名称'
            : scene.actors.some((a) => a.name === value)
              ? '角色名称已存在'
              : undefined,
      });
      if (name === undefined) return;
      if (!name.trim() || scene.actors.some((a) => a.name === name))
        throw new Error('角色名称无效或重复');
      const relative = `actors/actor-${crypto.randomUUID()}.kitten.js`,
        target = this.vscode.Uri.file(
          path.join(path.dirname(this.uri.fsPath), relative),
        );
      await this.vscode.workspace.fs.createDirectory(
        this.vscode.Uri.file(path.dirname(target.fsPath)),
      );
      scene.actors.push({ name, file: relative });
      this.actor = scene.actors.length - 1;
      await this.saveEdit(
        doc,
        version,
        config,
        (edit) => {
          edit.createFile(target, { overwrite: false });
          edit.insert(
            target,
            new this.vscode.Position(0, 0),
            'onStart(() => {\n});\n',
          );
        },
        target,
      );
      return this.vscode.window.showTextDocument(target, { preview: false });
    }
    const actor = scene.actors[this.actor];
    if (!actor) throw new Error('请先选择角色');
    if (message.type === 'addCostume') {
      const files = await this.vscode.window.showOpenDialog({
        canSelectMany: false,
        filters: { 'PNG 图片': ['png'] },
        openLabel: '添加造型',
      });
      if (!files?.length) return;
      if (files[0].scheme !== 'file') throw new Error('请选择本地 PNG 图片');
      const bytes = fs.readFileSync(files[0].fsPath);
      if (
        bytes.length < 8 ||
        !bytes
          .subarray(0, 8)
          .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      )
        throw new Error('请选择 PNG 图片');
      if (doc.version !== version)
        throw new Error('work.json 已发生变化，请重试');
      const list = actor.costumes
        ? [...actor.costumes]
        : actor.image
          ? [{ name: '造型 1', image: actor.image }]
          : [];
      if (list.length >= 100) throw new Error('每个角色最多 100 个造型');
      const name = path.basename(
        files[0].fsPath,
        path.extname(files[0].fsPath),
      );
      const rel = `assets/costume-${crypto.randomUUID()}.png`,
        dest = path.join(path.dirname(this.uri.fsPath), rel);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(files[0].fsPath, dest, fs.constants.COPYFILE_EXCL);
      try {
        list.push({ name, image: rel });
        actor.costumes = list;
        delete actor.image;
        await this.saveEdit(doc, version, config);
      } catch (error) {
        if (doc.version === version) {
          try {
            fs.unlinkSync(dest);
          } catch {}
        }
        throw error;
      }
      return;
    }
    if (message.type === 'removeCostume') {
      const list = actor.costumes
        ? [...actor.costumes]
        : actor.image
          ? [{ name: '造型 1', image: actor.image }]
          : [];
      if (!Number.isInteger(message.index) || !list[message.index]) return;
      if (list.length <= 1) throw new Error('角色需要至少一个造型');
      const answer = await this.vscode.window.showWarningMessage(
        `移除造型 ${list[message.index].name}？图片文件会保留。`,
        { modal: true },
        '移除',
      );
      if (answer !== '移除') return;
      list.splice(message.index, 1);
      this.costume = 0;
      actor.costumes = list;
      delete actor.image;
      return this.saveEdit(doc, version, config);
    }
  }
  html(webview) {
    const nonce = crypto.randomBytes(16).toString('hex');
    return `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; frame-src http: https:; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'"><style>
    body{padding:0;color:var(--vscode-foreground);font:13px var(--vscode-font-family)} header{display:flex;align-items:center;justify-content:space-between;padding:10px 12px;font-weight:600} button,select{color:inherit;background:var(--vscode-button-secondaryBackground);border:0;border-radius:4px;padding:6px;cursor:pointer} button:hover{background:var(--vscode-button-secondaryHoverBackground)} select{max-width:65%} iframe{display:block;width:100%;height:230px;background:#fff;border:0} .toolbar{display:flex;gap:6px;align-items:center;padding:8px 10px} .section{padding:6px 10px 12px;border-top:1px solid var(--vscode-panel-border)} .section h3{font-size:12px;margin:8px 0;color:var(--vscode-descriptionForeground)} .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(72px,1fr));gap:6px}.tile{position:relative;min-width:0;border:1px solid transparent;background:var(--vscode-editor-background);padding:5px;text-align:center;border-radius:5px;cursor:pointer}.tile.active{border-color:var(--vscode-focusBorder);background:var(--vscode-list-activeSelectionBackground)} .tile img,.placeholder{width:48px;height:48px;object-fit:contain;display:block;margin:0 auto 4px}.placeholder{display:grid;place-items:center;background:var(--vscode-input-background);font-size:22px}.name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.remove{position:absolute;right:2px;top:2px;padding:1px 5px} .hint{padding:12px;color:var(--vscode-descriptionForeground)}
    #main{container-type:inline-size} iframe#stage{height:var(--stage-height,75cqw)} #resizeStage{height:16px;display:flex;align-items:center;justify-content:center;cursor:ns-resize;touch-action:none;background:var(--vscode-sideBar-background)} #resizeStage:after{content:'';width:36px;height:3px;border-radius:2px;background:var(--vscode-descriptionForeground)} #resizeStage:hover:after,#resizeStage:focus-visible:after{background:var(--vscode-focusBorder)} body.resizing iframe{pointer-events:none}
    </style></head><body><header>舞台与角色 <button id="run" title="保存后运行">▶ 运行</button></header><div id="empty" class="hint">打开 work.json 或角色脚本并运行，加载项目。</div><div id="main" hidden><iframe id="stage" title="项目舞台" allow="clipboard-read; clipboard-write; fullscreen"></iframe><div id="workControls"><div class="toolbar"><span>场景</span><select id="scenes"></select></div><div class="section"><h3>角色</h3><div id="actors" class="grid"></div><button id="addActor">＋ 新建角色</button></div><div class="section"><h3>角色造型</h3><div id="costumes" class="grid"></div><button id="addCostume">＋ 添加 PNG 造型</button></div></div></div><script nonce="${nonce}">
    const vscode=acquireVsCodeApi(),send=(type,extra={})=>vscode.postMessage({type,...extra});const $=id=>document.getElementById(id);let selected=null;
    const stage=$('stage'),handle=document.createElement('div');handle.id='resizeStage';handle.tabIndex=0;handle.setAttribute('role','separator');handle.setAttribute('aria-label','调整舞台预览高度');handle.setAttribute('aria-orientation','horizontal');stage.after(handle);const saved=vscode.getState()||{};function setHeight(height){height=Math.max(140,Math.min(1200,Math.round(height)));stage.style.setProperty('--stage-height',height+'px');handle.setAttribute('aria-valuenow',height);vscode.setState({...vscode.getState(),stageHeight:height})}if(Number.isFinite(saved.stageHeight))setHeight(saved.stageHeight);handle.addEventListener('pointerdown',e=>{if(e.button!==0)return;const start=e.clientY,height=stage.getBoundingClientRect().height;handle.setPointerCapture(e.pointerId);document.body.classList.add('resizing');const move=event=>setHeight(height+event.clientY-start);const end=()=>{document.body.classList.remove('resizing');handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',end);handle.removeEventListener('pointercancel',end)};handle.addEventListener('pointermove',move);handle.addEventListener('pointerup',end);handle.addEventListener('pointercancel',end);e.preventDefault()});handle.addEventListener('keydown',e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){setHeight(stage.getBoundingClientRect().height+(e.key==='ArrowUp'?-20:20));e.preventDefault()}});
    function tile(item,index,kind,active){const el=document.createElement('div');el.className='tile'+(active?' active':'');if(item.image){const img=document.createElement('img');img.src=item.image;el.appendChild(img)}else{const p=document.createElement('div');p.className='placeholder';p.textContent=kind==='actor'?'◉':'▧';el.appendChild(p)}const name=document.createElement('div');name.className='name';name.textContent=item.name;name.title=item.name;el.appendChild(name);if(kind==='actor')el.onclick=()=>send('actor',{index});else{el.onclick=()=>send('costume',{index});const b=document.createElement('button');b.className='remove';b.title='移除造型';b.textContent='×';b.onclick=e=>{e.stopPropagation();send('removeCostume',{index})};el.appendChild(b)}return el}
    window.addEventListener('message',event=>{const m=event.data;if(m.type==='stage')$('stage').src=m.url;if(m.type==='standalone'){$('empty').hidden=true;$('main').hidden=false;$('workControls').hidden=true;return}if(m.type!=='state')return;$('workControls').hidden=false;$('empty').hidden=true;$('main').hidden=false;selected=m.actor;$('scenes').replaceChildren(...m.scenes.map((s,i)=>{const o=document.createElement('option');o.value=i;o.textContent=s.name;return o}));$('scenes').value=m.scene;$('actors').replaceChildren(...m.actors.map((a,i)=>tile(a,i,'actor',i===m.actor)));$('costumes').replaceChildren(...m.costumes.map((a,i)=>tile(a,i,'costume',i===m.costume)));$('addCostume').disabled=m.actor===null;});$('run').onclick=()=>send('run');$('scenes').onchange=e=>send('scene',{index:Number(e.target.value)});$('addActor').onclick=()=>send('addActor');$('addCostume').onclick=()=>send('addCostume');send('ready');
    </script></body></html>`;
  }
}
module.exports = { WorkSidebar };
