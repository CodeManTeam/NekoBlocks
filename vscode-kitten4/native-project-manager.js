'use strict';
const fs = require('node:fs');
const path = require('node:path');

async function switchEntityMode(vscode, uri) {
  if (uri?.scheme !== 'file') throw new Error('项目清单必须是本地文件');
  const document = await vscode.workspace.openTextDocument(uri);
  const version = document.version;
  let manifest;
  try { manifest = JSON.parse(document.getText().replace(/^\uFEFF/, '')); }
  catch (error) { throw new Error(`项目清单无法解析：${error.message}`); }
  if (manifest.format !== 'kitten4-project' || !Array.isArray(manifest.entities)) throw new Error('当前 work.json 不是导入作品项目');
  const entities = manifest.entities.map((entity, index) => ({
    label: `${entity.kind === 'actors' ? '角色' : '场景'}：${entity.name || entity.id}`,
    description: `${entity.id} · 当前为${entity.mode === 'code' ? '代码' : '积木'}模式`,
    entity,
    index,
  }));
  const selected = await vscode.window.showQuickPick(entities, { placeHolder: '选择要切换编辑模式的实体', matchOnDescription: true });
  if (!selected) return;
  const entity = selected.entity, nextMode = entity.mode === 'code' ? 'blocks' : 'code';
  const message = nextMode === 'code'
    ? `切换 ${entity.name || entity.id} 到代码模式会用该源码替换此实体的全部原有积木脚本。原始模板会保留；继续吗？`
    : `切回积木模式后，当前源码不会参与构建，恢复模板中的原始积木工作区。继续吗？`;
  const confirm = await vscode.window.showWarningMessage(message, { modal: true }, '切换');
  if (confirm !== '切换') return;
  if (document.version !== version || document.isDirty) throw new Error('请先保存项目清单并重试');
  let scriptUri, createdScript = false;
  const edit = new vscode.WorkspaceEdit();
  if (nextMode === 'code') {
    entity.file ||= `scripts/${entity.kind}-${selected.index + 1}.kitten.js`;
    const relative = entity.file;
    if (path.isAbsolute(relative) || relative.split(/[\\/]/).includes('..')) throw new Error('源码路径必须位于项目目录内');
    scriptUri = vscode.Uri.file(path.resolve(path.dirname(uri.fsPath), relative));
    const fromRoot = path.relative(path.dirname(uri.fsPath), scriptUri.fsPath);
    if (!fromRoot || fromRoot === '..' || fromRoot.startsWith(`..${path.sep}`) || path.isAbsolute(fromRoot)) throw new Error('源码路径越过项目目录');
    entity.mode = 'code';
    let existing = false;
    try {
      const stat = fs.lstatSync(scriptUri.fsPath);
      if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('代码文件必须是普通文件');
      existing = true;
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (!existing) {
      fs.mkdirSync(path.dirname(scriptUri.fsPath), { recursive: true });
      fs.writeFileSync(scriptUri.fsPath, 'onStart(() => {\n  // Write the complete script for this entity.\n});\n', { flag: 'wx' });
      createdScript = true;
    }
  } else {
    entity.mode = 'blocks';
  }
  edit.replace(uri, new vscode.Range(document.positionAt(0), document.positionAt(document.getText().length)), JSON.stringify(manifest, null, 2) + '\n');
  try {
    if (!(await vscode.workspace.applyEdit(edit))) throw new Error('无法切换实体模式');
    if (!(await document.save())) throw new Error('项目清单未能保存');
  } catch (error) {
    if (createdScript) {
      try {
        const expected = 'onStart(() => {\n  // Write the complete script for this entity.\n});\n';
        if (fs.readFileSync(scriptUri.fsPath, 'utf8') === expected) fs.unlinkSync(scriptUri.fsPath);
      } catch {}
    }
    throw error;
  }
  if (scriptUri) {
    const script = await vscode.workspace.openTextDocument(scriptUri);
    await vscode.window.showTextDocument(scriptUri, { preview: false });
  } else {
    await vscode.window.showTextDocument(uri, { preview: false });
  }
  vscode.window.showInformationMessage(`${entity.name || entity.id} 已切换为${nextMode === 'code' ? '代码' : '积木'}模式；保存后自动构建。`);
}

module.exports = { switchEntityMode };
