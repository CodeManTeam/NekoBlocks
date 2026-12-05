const fs = require('node:fs');
const path = require('node:path');
const { parseJavaScript } = require('../../src/compiler/javascript-source');
const { compileSource } = require('../../src/compiler/source-compiler');

const [input, kind, id, output, variant] = process.argv.slice(2);
if (![6, 7].includes(process.argv.length) || !['actors', 'scenes'].includes(kind) || (variant !== undefined && !['--order', '--returns'].includes(variant))) {
  throw new Error('Usage: node fixtures/oop-check/build.js <template.bcm4> <actors|scenes> <entity-id> <new-output.bcm4> [--order|--returns]');
}
const project = JSON.parse(fs.readFileSync(input, 'utf8'));
// Isolate this diagnostic from the template's existing scripts and clones.
for (const group of ['actors', 'scenes']) {
  for (const entity of Object.values(project.theatre?.[group] || {})) {
    entity.block_data_json = { blocks: {}, connections: {}, comments: {} };
  }
}
const sourceFile = variant === '--order' ? 'order.js' : variant === '--returns' ? 'returns.js' : 'check.js';
const source = fs.readFileSync(path.join(__dirname, sourceFile), 'utf8');
const result = compileSource(project, parseJavaScript(project, kind, id, source), { scoped: true });
for (const [index, name] of ['firstResult', 'aliasResult', 'secondResult'].entries()) {
  const matches = Object.values(result.variables).filter(v => v.is_global && v.name === name);
  if (matches.length !== 1) throw new Error(`Cannot uniquely find ${name}`);
  matches[0].visible = true;
  matches[0].position = { x: -230, y: 150 - index * 45 };
}
fs.writeFileSync(output, JSON.stringify(result), { flag: 'wx' });
console.log(`Wrote ${output}`);
