const fs = require('node:fs');
const path = require('node:path');
const { applyAssetOperations } = require('../../src/project/project-assets');

const [input, output] = process.argv.slice(2);
if (!input || !output || process.argv.length !== 4) {
  throw new Error('Usage: node fixtures/interactive-cube/prepare-template.js <template.bcm4> <new-template.bcm4>');
}
const project = JSON.parse(fs.readFileSync(input, 'utf8'));
const actorId = '85f1720a-30f1-40f9-8b31-c27ce8814ad1';
if (!project.theatre?.actors?.[actorId]) throw new Error('Template does not contain the demo actor');
for (const kind of ['actors', 'scenes']) {
  for (const entity of Object.values(project.theatre[kind] || {})) {
    entity.block_data_json = { blocks: {}, connections: {}, comments: {} };
    if (kind === 'actors') entity.visible = false;
  }
}
for (const id of Object.keys(project.theatre.actors)) {
  if (id !== actorId) delete project.theatre.actors[id];
}
project.theatre.actors[actorId].name = '3D画笔';
for (const [id, group] of Object.entries(project.theatre.groups || {})) {
  group.actors = group.actors.filter(id => id === actorId);
  if (!group.actors.length) delete project.theatre.groups[id];
}
for (const scene of Object.values(project.theatre.scenes || {})) {
  scene.group_order = (scene.group_order || []).filter(id => project.theatre.groups[id]);
}
for (const variable of Object.values(project.variables || {})) variable.visible = false;
const sceneId = project.theatre.actors[actorId].scene;
const image = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, 'assets/background.png')).toString('base64');
const imported = applyAssetOperations(project, [{ type: 'importImages', kind: 'scenes', entityId: sceneId, images: [{ name: '深色网格', dataUrl: image }] }]);
const updated = applyAssetOperations(imported.project, [{ type: 'selectStyle', kind: 'scenes', entityId: sceneId, styleId: imported.results[0].ids[0] }]).project;
fs.writeFileSync(output, JSON.stringify(updated), { flag: 'wx' });
