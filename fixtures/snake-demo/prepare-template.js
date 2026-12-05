// Adds the two lists used by this isolated prototype to an existing Kitten template.
const fs = require('node:fs');
const { compileSource } = require('../../src/compiler/source-compiler');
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
  { id: 'snake-demo-ended', name: '游戏结束', global: true, initial: 0 }
], entities: [] };
const result = compileSource(project, source, { scoped: true });
result.variables['snake-demo-score'].position = { x: -280, y: 380 };
result.variables['snake-demo-ended'].position = { x: -280, y: 320 };
result.variables['snake-demo-score'].visible = true;
result.variables['snake-demo-ended'].visible = true;
fs.writeFileSync(output, JSON.stringify(result), { flag: 'wx' });
