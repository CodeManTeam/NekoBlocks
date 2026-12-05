'use strict';
const fs = require('node:fs');
const path = require('node:path');

function samePath(a, b) {
  a = path.resolve(a);
  b = path.resolve(b);
  return process.platform === 'win32'
    ? a.toLowerCase() === b.toLowerCase()
    : a === b;
}
function findWorkForSource(file, beforeRead = () => {}) {
  let dir = path.dirname(file);
  while (true) {
    const candidate = path.join(dir, 'work.json');
    if (fs.existsSync(candidate)) {
      beforeRead(candidate);
      let config;
      try {
        config = JSON.parse(
          fs.readFileSync(candidate, 'utf8').replace(/^\uFEFF/, ''),
        );
      } catch (error) {
        throw new Error(`无法读取 ${candidate}：${error.message}`);
      }
      const sources = (config.scenes || [])
        .flatMap((scene) => [
          scene.file,
          ...(scene.actors || []).map((actor) => actor.file),
        ])
        .filter((value) => typeof value === 'string');
      sources.push(...(config.format === 'kitten4-project' ? (config.entities || []).filter(entity => entity.mode === 'code').map(entity => entity.file) : []));
      if (sources.some((source) => samePath(path.resolve(dir, source), file)))
        return candidate;
    }
    const parent = path.dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}
async function selectWork(vscode) {
  const uri = vscode.window.activeTextEditor?.document?.uri;
  if (uri?.scheme === 'file') {
    if (path.basename(uri.fsPath).toLowerCase() === 'work.json') return uri;
    const found = findWorkForSource(uri.fsPath, (file) =>
      requireSaved(vscode, file),
    );
    if (found) return vscode.Uri.file(found);
  }
  const selected = await vscode.window.showOpenDialog({
    canSelectMany: false,
    filters: { 项目配置: ['json'] },
    openLabel: '选择 work.json',
  });
  return selected?.[0];
}
function requireSaved(vscode, file) {
  if (
    (vscode.workspace.textDocuments || []).some(
      (doc) =>
        doc.isDirty &&
        doc.uri?.scheme === 'file' &&
        samePath(doc.uri.fsPath, file),
    )
  )
    throw new Error(`请先保存项目文件：${file}`);
}
function compileSaved(vscode, loadTool, uri, output) {
  if (uri.scheme !== 'file') throw new Error('work.json 必须是本地文件');
  return loadTool(vscode, 'work-project').compileWorkFile(uri.fsPath, {
    output,
    beforeRead(file) {
      requireSaved(vscode, file);
    },
  });
}
async function manageWork(vscode, uri) {
  const doc = await vscode.workspace.openTextDocument(uri);
  const version = doc.version;
  let config;
  try {
    config = JSON.parse(doc.getText().replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new Error(`work.json 无法解析：${error.message}`);
  }
  if (!Array.isArray(config.scenes))
    throw new Error('work.json 缺少 scenes 数组');
  const pick = (items, placeHolder) =>
    vscode.window.showQuickPick(items, { placeHolder });
  const action = await pick(
    [
      { label: '管理变量和列表', id: 'variables' },
      { label: '调整场景顺序', id: 'scenes' },
      { label: '调整角色顺序', id: 'actors' },
    ],
    '选择项目设置',
  );
  if (!action) return;
  if (action.id === 'variables') {
    const scopes = [{ label: '全局', object: config }];
    for (const scene of config.scenes) {
      scopes.push({ label: `场景：${scene.name}`, object: scene });
      for (const actor of scene.actors || [])
        scopes.push({
          label: `角色：${scene.name} / ${actor.name}`,
          object: actor,
        });
    }
    const scope = await pick(scopes, '选择变量作用域');
    if (!scope) return;
    const items = scope.object.variables || [];
    if (!Array.isArray(items)) throw new Error('variables 必须是数组');
    const choice = await pick(
      [
        { label: '$(add) 新建变量或列表', add: true },
        ...items.map((value, index) => ({
          label: value.name,
          description: value.type === 'list' ? '列表' : '变量',
          index,
        })),
      ],
      '选择变量或新建',
    );
    if (!choice) return;
    if (choice.add) {
      const name = await vscode.window.showInputBox({
        prompt: '变量名称',
        validateInput: (v) =>
          !v.trim()
            ? '请输入名称'
            : items.some((x) => x.name === v)
              ? '名称已存在'
              : undefined,
      });
      if (name === undefined) return;
      if (!name.trim() || items.some((x) => x.name === name))
        throw new Error('变量名称无效或重复');
      const type = await pick(
        [
          { label: '变量', value: 'scalar' },
          { label: '列表', value: 'list' },
        ],
        '选择类型',
      );
      if (!type) return;
      const raw = await vscode.window.showInputBox({
        prompt: '初始值（JSON）',
        value: type.value === 'list' ? '[]' : '0',
      });
      if (raw === undefined) return;
      let value;
      try {
        value = JSON.parse(raw);
      } catch {
        throw new Error('初始值不是有效 JSON');
      }
      if (
        type.value === 'list'
          ? !Array.isArray(value)
          : value !== null && typeof value === 'object'
      )
        throw new Error('初始值类型与变量类型不符');
      const item = {
        name,
        ...(type.value === 'list' ? { type: 'list' } : {}),
        value,
      };
      if (type.value === 'list') {
        const id = await vscode.window.showInputBox({
          prompt: '列表 ID（源码引用列表时使用）',
          value: name,
        });
        if (id === undefined) return;
        if (!id.trim()) throw new Error('列表 ID 不能为空');
        item.id = id;
      }
      items.push(item);
      scope.object.variables = items;
    } else {
      const item = items[choice.index];
      const operation = await pick(
        [
          { label: '修改初始值', id: 'value' },
          { label: '修改名称', id: 'name' },
          { label: '初始显示位置（X、Y）', id: 'position' },
          { label: '初始显示偏移（X、Y）', id: 'offset' },
          { label: '初始显示状态', id: 'visible' },
          { label: '初始显示缩放', id: 'scale' },
          { label: '初始显示样式', id: 'theme' },
          { label: '删除', id: 'delete' },
        ],
        '选择操作',
      );
      if (!operation) return;
      if (operation.id === 'delete') {
        const confirm = await vscode.window.showWarningMessage(
          `删除 ${item.name}？`,
          { modal: true },
          '删除',
        );
        if (confirm !== '删除') return;
        items.splice(choice.index, 1);
      } else if (operation.id === 'name') {
        const name = await vscode.window.showInputBox({
          prompt: '变量名称',
          value: item.name,
        });
        if (name === undefined) return;
        if (
          !name.trim() ||
          items.some((x, i) => i !== choice.index && x.name === name)
        )
          throw new Error('变量名称无效或重复');
        item.name = name;
      } else if (operation.id === 'position' || operation.id === 'offset') {
        const label =
          operation.id === 'position' ? '初始显示位置' : '初始显示偏移';
        const point = item[operation.id] || { x: 0, y: 0 };
        const next = {};
        for (const axis of ['x', 'y']) {
          const raw = await vscode.window.showInputBox({
            prompt: `${label} ${axis.toUpperCase()}（-1000000 到 1000000）`,
            value: String(point[axis] ?? 0),
            validateInput: (value) =>
              value.trim() &&
              Number.isFinite(Number(value)) &&
              Math.abs(Number(value)) <= 1000000
                ? undefined
                : '请输入范围内的数字',
          });
          if (raw === undefined) return;
          const value = Number(raw);
          if (
            !raw.trim() ||
            !Number.isFinite(value) ||
            Math.abs(value) > 1000000
          )
            throw new Error('坐标必须是范围内的数字');
          next[axis] = value;
        }
        item[operation.id] = next;
      } else if (operation.id === 'visible') {
        const selected = await pick(
          [
            { label: '显示', value: true },
            { label: '隐藏', value: false },
          ],
          '选择初始显示状态',
        );
        if (!selected) return;
        item.visible = selected.value;
      } else if (operation.id === 'theme') {
        const selected = await pick(
          [
            { label: '普通（common）', value: 'common' },
            { label: '计分（score）', value: 'score' },
            { label: '纯净（pure）', value: 'pure' },
          ],
          '选择初始显示样式',
        );
        if (!selected) return;
        item.theme = selected.value;
      } else if (operation.id === 'scale') {
        const raw = await vscode.window.showInputBox({
          prompt: '初始显示缩放（0.01 到 100）',
          value: String(item.scale ?? 1),
        });
        if (raw === undefined) return;
        const value = Number(raw);
        if (
          !raw.trim() ||
          !Number.isFinite(value) ||
          value < 0.01 ||
          value > 100
        )
          throw new Error('显示缩放必须在 0.01 到 100 之间');
        item.scale = value;
      } else {
        const raw = await vscode.window.showInputBox({
          prompt: '初始值（JSON）',
          value: JSON.stringify(
            Object.hasOwn(item, 'value')
              ? item.value
              : item.type === 'list'
                ? []
                : 0,
          ),
        });
        if (raw === undefined) return;
        let value;
        try {
          value = JSON.parse(raw);
        } catch {
          throw new Error('初始值不是有效 JSON');
        }
        if (
          item.type === 'list'
            ? !Array.isArray(value)
            : value !== null && typeof value === 'object'
        )
          throw new Error('初始值类型与变量类型不符');
        item.value = value;
      }
    }
  } else {
    let list = config.scenes;
    if (action.id === 'actors') {
      const scene = await pick(
        config.scenes.map((value) => ({ label: value.name, value })),
        '选择场景',
      );
      if (!scene) return;
      list = scene.value.actors;
      if (!Array.isArray(list)) throw new Error('场景缺少 actors 数组');
    }
    const selected = await pick(
      list.map((value, index) => ({ label: value.name, index })),
      '选择要移动的项目',
    );
    if (!selected) return;
    const destination = await pick(
      list.map((value, index) => ({
        label: `${index + 1}. ${value.name}`,
        index,
      })),
      '选择新位置',
    );
    if (!destination) return;
    const [item] = list.splice(selected.index, 1);
    list.splice(destination.index, 0, item);
  }
  if (doc.version !== version)
    throw new Error('work.json 在操作期间发生变化，请重试');
  const edit = new vscode.WorkspaceEdit();
  edit.replace(
    uri,
    new vscode.Range(doc.positionAt(0), doc.positionAt(doc.getText().length)),
    JSON.stringify(config, null, 2) + '\n',
  );
  if (!(await vscode.workspace.applyEdit(edit)))
    throw new Error('无法更新 work.json');
  await vscode.window.showTextDocument(doc);
  vscode.window.showInformationMessage(
    '已更新 work.json，请保存后运行或导出。',
  );
}
module.exports = {
  selectWork,
  findWorkForSource,
  requireSaved,
  compileSaved,
  manageWork,
};
