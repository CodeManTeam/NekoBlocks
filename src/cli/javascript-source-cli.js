const fs = require('node:fs');
const path = require('node:path');
const { parseJavaScript } = require('../compiler/javascript-source');
const { compileSource } = require('../compiler/source-compiler');
try {
  const [mode, templatePath, kind, entityId, inputPath, outputPath] = process.argv.slice(2);
  if (!['--json', '--bcm4'].includes(mode) || !templatePath || !['actors', 'scenes'].includes(kind) || !entityId || !inputPath || !outputPath || process.argv.length !== 8) throw new Error('Usage: node src/cli/javascript-source-cli.js <--json|--bcm4> <template.bcm4> <actors|scenes> <entity-id> <source.js> <new-output>');
  if ([templatePath, inputPath].some(input => path.resolve(input).toLowerCase() === path.resolve(outputPath).toLowerCase())) throw new Error('Output must differ from inputs');
  const project = JSON.parse(fs.readFileSync(templatePath, 'utf8'));
  const source = parseJavaScript(project, kind, entityId, fs.readFileSync(inputPath, 'utf8'));
  const result = mode === '--json' ? source : compileSource(project, source, { scoped: true });
  fs.writeFileSync(outputPath, JSON.stringify(result, null, mode === '--json' ? 2 : 0) + '\n', { flag: 'wx' });
  console.log(`Wrote ${outputPath}`);
} catch (error) { console.error(error.message); process.exitCode = 1; }
