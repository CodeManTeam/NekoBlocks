// Adds the two lists used by this isolated prototype to an existing Kitten template.
const fs = require('node:fs');
const { compileSource } = require('../../src/compiler/source-compiler');
const { applyAssetOperations } = require('../../src/project/project-assets');
const path = require('node:path');
const [input, output] = process.argv.slice(2);
if (!input || !output || process.argv.length !== 4) throw new Error('Usage: node fixtures/snake-demo/prepare-template.js <template.bcm4> <new-template.bcm4>');
const project = JSON.parse(fs.readFileSync(input, 'utf8'));
for (const kind of ['actors', 'scenes']) {
  for (const entity of Object.values(project.theatre[kind] || {})) entity.block_data_json = { blocks: {}, connections: {}, comments: {} };
}
for (const [id, actor] of Object.entries(project.theatre.actors || {})) {
  if (!['85f1720a-30f1-40f9-8b31-c27ce8814ad1', 'f016c17a-ef82-42d1-9068-471f4ef70dfa'].includes(id)) actor.visible = false;
}
const source = { version: 1, variables: [
  { id: 'snake-demo-xs', name: '蛇身X', global: true, kind: 'list', initial: [] },
  { id: 'snake-demo-ys', name: '蛇身Y', global: true, kind: 'list', initial: [] },
  { id: 'snake-demo-score', name: '得分演示', global: true, initial: 0 },
  { id: 'star-snake-level', name: '等级', global: true, initial: 1 },
  { id: 'star-snake-pause', name: '暂停', global: true, initial: 0 },
  { id: 'snake-demo-ended', name: '游戏结束', global: true, initial: 0 }
], entities: [] };
let result = compileSource(project, source, { scoped: true });
const snakeId = '85f1720a-30f1-40f9-8b31-c27ce8814ad1';
const foodId = 'f016c17a-ef82-42d1-9068-471f4ef70dfa';
const sceneId = result.theatre.actors[snakeId].scene;
const batId = 'f9dcb419-9a0b-4b6d-ad24-5fd9f62367b3';
if (result.theatre.actors[batId]) result = applyAssetOperations(result, [{ type: 'removeActor', entityId: batId }]).project;
for (const [kind, entityId, filename, label] of [
  ['actors', snakeId, 'snake.png', '小蛇'],
  ['actors', foodId, 'food.png', '星光果实'],
  ['scenes', sceneId, 'background.png', '草地棋盘']
]) {
  const oldStyles = [...result.theatre[kind][entityId].styles];
  const dataUrl = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, 'assets', filename)).toString('base64');
  const imported = applyAssetOperations(result, [{ type: 'importImages', kind, entityId, images: [{ name: label, dataUrl }] }]);
  result = imported.project;
  const styleId = imported.results[0].ids[0];
  result = applyAssetOperations(result, [{ type: 'selectStyle', kind, entityId, styleId }, ...oldStyles.map(old => ({ type: 'removeStyle', kind, entityId, styleId: old }))]).project;
  result.theatre[kind][entityId].name = label;
}

result.variables['snake-demo-score'].position = { x: -280, y: 380 };
result.variables['snake-demo-ended'].position = { x: -280, y: 320 };
result.variables['star-snake-level'].position = { x: -280, y: 260 };
result.variables['star-snake-pause'].position = { x: -280, y: 200 };
result.variables['star-snake-level'].visible = true;
result.variables['star-snake-pause'].visible = true;
result.variables['snake-demo-score'].visible = true;
result.variables['snake-demo-ended'].visible = true;
fs.writeFileSync(output, JSON.stringify(result), { flag: 'wx' });
