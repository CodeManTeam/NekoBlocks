const fs = require('node:fs');
const { compileSource } = require('../../src/compiler/source-compiler');
const [input, output] = process.argv.slice(2);
if (!input || !output || process.argv.length !== 4) throw new Error('Usage: node fixtures/function-check/prepare-template.js <template.bcm4> <new-template.bcm4>');
const project = JSON.parse(fs.readFileSync(input, 'utf8'));
for (const kind of ['actors', 'scenes']) for (const entity of Object.values(project.theatre[kind] || {})) entity.block_data_json = { blocks: {}, connections: {}, comments: {} };
const variables = ['并发参数结果', '递归参数结果'].map((name, index) => ({ id: `function-check-${index}`, name, global: true, initial: 0 }));
const result = compileSource(project, { version: 1, variables, entities: [] }, { scoped: true });
for (let index = 0; index < variables.length; index++) {
  result.variables[`function-check-${index}`].position = { x: -280, y: 380 - index * 60 };
  result.variables[`function-check-${index}`].visible = true;
}
fs.writeFileSync(output, JSON.stringify(result), { flag: 'wx' });
