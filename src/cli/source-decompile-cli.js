const fs = require('node:fs');
const path = require('node:path');
const { decompileEntity } = require('../compiler/source-decompiler');

try {
  const [projectPath, kind, entityId, outputPath] = process.argv.slice(2);
  if (!projectPath || !['actors', 'scenes'].includes(kind) || !entityId || !outputPath || process.argv.length !== 6) throw new Error('Usage: node src/cli/source-decompile-cli.js <project.bcm4> <actors|scenes> <entity-id> <new-source.json>');
  if (path.resolve(projectPath).toLowerCase() === path.resolve(outputPath).toLowerCase()) throw new Error('Output must differ from project');
  const source = decompileEntity(JSON.parse(fs.readFileSync(projectPath, 'utf8')), kind, entityId);
  fs.writeFileSync(outputPath, JSON.stringify(source, null, 2) + '\n', { flag: 'wx' });
  console.log(`Decompiled ${kind}/${entityId} to ${outputPath}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
