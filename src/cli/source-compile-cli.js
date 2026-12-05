const fs = require('node:fs');
const path = require('node:path');
const { compileSource } = require('../compiler/source-compiler');

try {
  const [templatePath, sourcePath, outputPath, mode] = process.argv.slice(2);
  if (!templatePath || !sourcePath || !outputPath || (mode !== undefined && mode !== '--scoped') || process.argv.length > 6) throw new Error('Usage: node src/cli/source-compile-cli.js <template.bcm4> <source.json> <new-output.bcm4> [--scoped]');
  if (path.resolve(templatePath).toLowerCase() === path.resolve(outputPath).toLowerCase()) throw new Error('Output must differ from template');
  if (path.resolve(sourcePath).toLowerCase() === path.resolve(outputPath).toLowerCase()) throw new Error('Output must differ from source');
  const result = compileSource(JSON.parse(fs.readFileSync(templatePath, 'utf8')), JSON.parse(fs.readFileSync(sourcePath, 'utf8')), { scoped: mode === '--scoped' });
  fs.writeFileSync(outputPath, JSON.stringify(result), { flag: 'wx' });
  console.log(`Compiled ${outputPath}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
