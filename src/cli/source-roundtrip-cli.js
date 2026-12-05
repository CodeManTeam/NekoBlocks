const fs = require('node:fs');
const path = require('node:path');
const { isDeepStrictEqual } = require('node:util');
const { decompileEntity } = require('../compiler/source-decompiler');
const { compileSource } = require('../compiler/source-compiler');

try {
  const [inputPath, outputPath] = process.argv.slice(2);
  if (!inputPath || !outputPath || process.argv.length !== 4) throw new Error('Usage: node src/cli/source-roundtrip-cli.js <original.bcm4> <new-output.bcm4>');
  if (path.resolve(inputPath).toLowerCase() === path.resolve(outputPath).toLowerCase()) throw new Error('Output must differ from original');
  const original = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
  const sources = [];
  for (const kind of ['actors', 'scenes']) {
    for (const id of Object.keys(original.theatre[kind] || {})) sources.push({ kind, id, source: decompileEntity(original, kind, id) });
  }
  let result = original;
  for (const item of sources) result = compileSource(result, item.source, { scoped: true });
  for (const item of sources) {
    if (!isDeepStrictEqual(decompileEntity(result, item.kind, item.id), item.source)) throw new Error(`Source differs after round trip: ${item.kind}/${item.id}`);
  }
  if (!isDeepStrictEqual(result.variables, original.variables)) throw new Error('Variable metadata changed');
  fs.writeFileSync(outputPath, JSON.stringify(result), { flag: 'wx' });
  console.log(`Round-tripped ${sources.length} entities to ${outputPath}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
