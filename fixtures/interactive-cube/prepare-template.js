const fs = require('node:fs');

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
project.theatre.actors[actorId].name = '交互立方体';
for (const [id, group] of Object.entries(project.theatre.groups || {})) {
  group.actors = group.actors.filter(id => id === actorId);
  if (!group.actors.length) delete project.theatre.groups[id];
}
for (const scene of Object.values(project.theatre.scenes || {})) {
  scene.group_order = (scene.group_order || []).filter(id => project.theatre.groups[id]);
}
for (const variable of Object.values(project.variables || {})) variable.visible = false;
fs.writeFileSync(output, JSON.stringify(project), { flag: 'wx' });
