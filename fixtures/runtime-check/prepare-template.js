const fs = require('node:fs');
const { compileSource } = require('../../src/compiler/source-compiler');
const [input, output] = process.argv.slice(2);
if (!input || !output || process.argv.length !== 4) throw new Error('Usage: node fixtures/runtime-check/prepare-template.js <template.bcm4> <new-template.bcm4>');
const project = JSON.parse(fs.readFileSync(input, 'utf8'));
for (const kind of ['actors', 'scenes']) {
  for (const entity of Object.values(project.theatre[kind] || {})) entity.block_data_json = { blocks: {}, connections: {}, comments: {} };
}
const variables = [
  { id: 'check-list', name: '验证列表', kind: 'list', global: true, initial: [11, 22] },
  ...['清空后长度', '第一项', '随机结果', '独立脚本', '停止后标记'].map((name, index) => ({ id: `check-${index}`, name, global: true, initial: 0 }))
];
const result = compileSource(project, { version: 1, variables, entities: [] }, { scoped: true });
for (let index = 0; index < 5; index++) {
  result.variables[`check-${index}`].position = { x: -280, y: 380 - index * 60 };
  result.variables[`check-${index}`].visible = true;
}
fs.writeFileSync(output, JSON.stringify(result), { flag: 'wx' });
