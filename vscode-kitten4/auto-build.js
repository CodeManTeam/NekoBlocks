'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');

const digest = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const stateName = '.kitten4/build-state.json';

function inside(root, file) {
  const relative = path.relative(root, file);
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function readState(file) {
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('构建清单必须是普通文件');
  } catch (error) { if (error.code === 'ENOENT') return undefined; throw error; }
  let state;
  try { state = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { throw new Error('构建清单无效；为避免覆盖，自动构建已停止'); }
  if (state.version !== 1 || state.project !== 'work.json' || state.output !== path.join('dist', 'work.bcm4') || !/^[a-f0-9]{64}$/.test(state.sha256))
    throw new Error('构建清单与当前项目不匹配；为避免覆盖，自动构建已停止');
  return state;
}

function writeState(file, data) {
  const temp = `${file}.${randomUUID()}.tmp`;
  let created = false;
  try {
    const fd = fs.openSync(temp, 'wx');
    created = true;
    fs.writeFileSync(fd, JSON.stringify(data, null, 2) + '\n');
    fs.closeSync(fd);
    fs.renameSync(temp, file);
    created = false;
  } finally { if (created) try { fs.unlinkSync(temp); } catch {} }
}

function publishBuild(writer, output, project, stateFile, expectedDigest) {
  const token = randomUUID(), stagedOutput = path.join(path.dirname(output), `.work-build-${token}.tmp`);
  const backup = path.join(path.dirname(output), `.work-build-${token}.bak`);
  let hadOutput = false, published = false, keepBackup = false;
  try {
    writer.writeBuildOutput(stagedOutput, project, false);
    try {
      fs.renameSync(output, backup);
      hadOutput = true;
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (hadOutput && digest(backup) !== expectedDigest) {
      fs.renameSync(backup, output);
      hadOutput = false;
      throw new Error('dist/work.bcm4 在发布期间发生变化，已保留原文件');
    }
    fs.renameSync(stagedOutput, output);
    published = true;
    writeState(stateFile, {
      version: 1,
      project: 'work.json',
      output: path.join('dist', 'work.bcm4'),
      sha256: digest(output),
    });
  } catch (error) {
    try {
      if (published) fs.unlinkSync(output);
      if (hadOutput) fs.renameSync(backup, output);
      hadOutput = false;
    } catch (restoreError) {
      keepBackup = true;
      throw new Error(`${error.message}；恢复旧产物失败，请保留备份文件 ${backup}（${restoreError.message}）`);
    }
    throw error;
  } finally {
    for (const file of keepBackup ? [stagedOutput] : [stagedOutput, backup]) try { fs.unlinkSync(file); } catch {}
  }
}

function findProject(file) {
  let dir = path.dirname(path.resolve(file));
  while (true) {
    const config = path.join(dir, 'work.json');
    if (fs.existsSync(config)) return config;
    const parent = path.dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

function createAutoBuild(vscode, loadTool) {
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 20);
  status.name = 'Kitten4 构建状态';
  let pending = Promise.resolve();
  let disposed = false;
  const show = (text, detail) => {
    if (disposed) return;
    status.text = text;
    status.tooltip = detail;
    status.show();
  };
  async function build(config) {
    const dir = path.dirname(config), dist = path.join(dir, 'dist'), output = path.join(dist, 'work.bcm4');
    const stateDir = path.join(dir, '.kitten4'), stateFile = path.join(stateDir, 'build-state.json');
    show('$(sync~spin) Kitten4 构建中', config);
    try {
      const compiler = loadTool(vscode, 'work-project');
      const writer = loadTool(vscode, 'build-output');
      const project = compiler.compileWorkFile(config, {
        output,
        beforeRead: file => {
          require('./work-manager').requireSaved(vscode, file);
          const realRoot = fs.realpathSync(dir), realFile = fs.realpathSync(file);
          if (!inside(realRoot, realFile)) throw new Error(`项目引用越过项目目录，自动构建已拒绝：${file}`);
        },
      });
      try { fs.mkdirSync(dist); } catch (error) { if (error.code !== 'EEXIST') throw error; }
      const stat = fs.lstatSync(dist);
      if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('dist 必须是项目中的普通目录');
      let exists = false;
      try {
        const target = fs.lstatSync(output);
        if (!target.isFile() || target.isSymbolicLink()) throw new Error('构建产物必须是普通文件');
        exists = true;
      } catch (error) { if (error.code !== 'ENOENT') throw error; }
      try { fs.mkdirSync(stateDir); } catch (error) { if (error.code !== 'EEXIST') throw error; }
      const stateDirStat = fs.lstatSync(stateDir);
      if (!stateDirStat.isDirectory() || stateDirStat.isSymbolicLink()) throw new Error('.kitten4 必须是项目内普通目录');
      const priorState = readState(stateFile);
      const currentDigest = exists ? digest(output) : undefined;
      if (exists && (!priorState || priorState.sha256 !== currentDigest))
        throw new Error('dist/work.bcm4 没有匹配的项目构建清单，或已被外部修改；自动构建不会覆盖它');
      publishBuild(writer, output, project, stateFile, currentDigest);
      show('$(check) Kitten4 已构建', output);
      return {ok:true, output};
    } catch (error) {
      const artifact = path.join(path.dirname(config), 'dist', 'work.bcm4');
      let suffix = '尚无可运行产物';
      try {
        const stat = fs.lstatSync(artifact);
        if (stat.isFile() && !stat.isSymbolicLink()) {
          const prior = readState(path.join(path.dirname(config), stateName));
          suffix = prior?.sha256 === digest(artifact)
            ? '旧产物已保留，但可能过期'
            : '已有文件未被接管或修改';
        }
      } catch (statusError) { if (statusError.code !== 'ENOENT') suffix = '产物状态无法确认'; }
      const label = suffix.startsWith('旧产物')
        ? '$(error) 构建失败，产物可能过期'
        : suffix === '尚无可运行产物'
          ? '$(error) 构建失败，尚无产物'
          : '$(error) 构建失败，已有文件未更改';
      show(label, `${config}\n${suffix}。\n${error.message}`);
      vscode.window.showErrorMessage(`Kitten4 自动构建失败：${error.message}；${suffix}。`);
      return {ok:false, error:error.message};
    }
  }
  function onFileSaved(savedPath) {
    if (typeof savedPath !== 'string') return;
    const file = path.resolve(savedPath), config = findProject(file);
    if (!config) return;
    const relative = path.relative(path.dirname(config), file);
    if (relative.split(path.sep)[0].toLowerCase() === 'dist') return;
    pending = pending.then(() => build(config));
  }
  function onSave(document) {
    if (document.uri?.scheme === 'file') onFileSaved(document.uri.fsPath);
  }
  function buildNow(config) {
    const result = pending.then(() => build(path.resolve(config)));
    pending = result.then(() => undefined, () => undefined);
    return result;
  }
  return { onSave, onFileSaved, buildNow, dispose() { disposed = true; status.dispose(); }, whenIdle: () => pending };
}
module.exports = { createAutoBuild, findProject };
