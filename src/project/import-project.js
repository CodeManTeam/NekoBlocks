'use strict';
const fs = require('node:fs');
const path = require('node:path');
function importBcm4(input, directory) {
  if (typeof input !== 'string' || typeof directory !== 'string') throw new Error('Input and project directory are required');
  const source = path.resolve(input), target = path.resolve(directory);
  if (!fs.existsSync(source)) throw new Error('作品文件不存在');
  if (fs.existsSync(target)) throw new Error('项目目录已存在');
  const project = JSON.parse(fs.readFileSync(source, 'utf8').replace(/^\uFEFF/, ''));
  if (!project.theatre?.actors || !project.theatre?.scenes) throw new Error('不是完整的 Kitten4 作品');
  fs.mkdirSync(target);
  const created = [];
  try {
  const template = path.join(target, 'template.bcm4');
  fs.copyFileSync(source, template, fs.constants.COPYFILE_EXCL);
  created.push(template);
  const entities = [];
  for (const kind of ['scenes', 'actors']) {
    for (const [id, entity] of Object.entries(project.theatre[kind] || {})) {
      entities.push({ kind, id, name: entity.name || id, mode: 'blocks' });
    }
  }
  const manifest = { version: 1, format: 'kitten4-project', name: path.basename(target), template: 'template.bcm4', entities };
  const config = path.join(target, 'work.json');
  fs.writeFileSync(config, JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
  created.push(config);
  return manifest;
  } catch (error) {
    for (const file of created) try { fs.unlinkSync(file); } catch {}
    try { fs.rmdirSync(target); } catch {}
    throw error;
  }
}

module.exports = { importBcm4 };
