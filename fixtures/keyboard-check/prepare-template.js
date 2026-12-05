const fs = require('node:fs');
const { compileSource } = require('../../src/compiler/source-compiler');
const [input, output] = process.argv.slice(2);
if (!input || !output || process.argv.length !== 4) throw new Error('Usage: node fixtures/keyboard-check/prepare-template.js <template.bcm4> <new-template.bcm4>');
const project = JSON.parse(fs.readFileSync(input, 'utf8'));
for (const kind of ['actors', 'scenes']) for (const entity of Object.values(project.theatre[kind] || {})) entity.block_data_json = { blocks: {}, connections: {}, comments: {} };
const names = ['上键状态', 'W键状态', '方向X状态', '方向Y状态', '采样次数'];
const variables = names.map((name, index) => ({ id: `keyboard-check-${index}`, name, global: true, initial: 0 }));
const result = compileSource(project, { version: 1, variables, entities: [] }, { scoped: true });
for (let index = 0; index < names.length; index++) {
  result.variables[`keyboard-check-${index}`].position = { x: -280, y: 380 - index * 60 };
  result.variables[`keyboard-check-${index}`].visible = true;
}
fs.writeFileSync(output, JSON.stringify(result), { flag: 'wx' });
