'use strict';
const $ = id => document.getElementById(id);
let project, active, downloadUrl;
const editor = $('editor');
function select(file) {
  active = file; editor.value = project.sources[file]; editor.disabled = false; $('filename').textContent = file;
  document.querySelectorAll('[data-file]').forEach(el => el.classList.toggle('selected', el.dataset.file === file));
}
function invalidate() { if (downloadUrl) URL.revokeObjectURL(downloadUrl); downloadUrl = null; $('download').hidden = true; }
editor.addEventListener('input', () => { project.sources[active] = editor.value; $('save-state').textContent = '页面中有修改'; invalidate(); $('status').textContent = '等待重新构建'; $('message').textContent = '脚本已更改，请重新构建。'; });
async function init() {
 try {
  const response = await fetch('/api/example'); if (!response.ok) throw Error('无法读取示例'); project = await response.json();
  $('project-name').textContent = project.config.name; $('save-state').textContent = '示例已加载';
  for (const scene of project.config.scenes) {
   const section = document.createElement('div'); section.className = 'scene';
   const label = document.createElement('div'); label.className = 'scene-label'; label.textContent = '▾  场景  /  ' + scene.name; section.append(label);
   const add = (name, file, type) => { const row = document.createElement('div'); row.className = 'tree-row'; const caption = document.createElement('span'); caption.textContent = type + '  ' + name; row.append(caption); if (file) { const button = document.createElement('button'); button.dataset.file = file; button.textContent = file; button.onclick = () => select(file); row.append(button); } else { const note = document.createElement('small'); note.textContent = '无脚本'; row.append(note); } section.append(row); };
   if (scene.file) add(scene.name, scene.file, '场景脚本'); else { const note = document.createElement('p'); note.className = 'empty'; note.textContent = '场景未配置脚本'; section.append(note); }
   scene.actors.forEach(a => add(a.name, a.file, '角色')); $('tree').append(section);
  }
  select(Object.keys(project.sources)[0]); $('build').disabled = false;
 } catch (error) { $('project-name').textContent = '加载失败'; $('message').textContent = error.message; $('status').textContent = '错误'; }
}
$('build').onclick = async () => {
 invalidate(); $('build').disabled = true; $('status').textContent = '构建中'; $('message').textContent = '正在编译所有脚本…';
 try { const response = await fetch('/api/build', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({sources:project.sources})}); const data = await response.json(); if (!response.ok) throw Error(data.error || '构建失败'); downloadUrl = URL.createObjectURL(new Blob([JSON.stringify(data.project, null, 2) + '\n'], {type:'application/json'})); $('download').href = downloadUrl; $('download').hidden = false; $('status').textContent = '构建成功'; $('message').textContent = '已生成新作品。请下载后在 Kitten 4 中验证。'; } catch (error) { $('status').textContent = '构建失败'; $('message').textContent = error.message; } finally { $('build').disabled = false; }
};
init();

