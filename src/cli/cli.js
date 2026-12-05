const fs = require('node:fs');
const path = require('node:path');
const { compile } = require('../compiler/compile');

try {
  if (process.argv[2] === '--list-actors' && process.argv.length === 4) {
    const project = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
    for (const [id, actor] of Object.entries(project.theatre?.actors || {})) console.log(`${id}\t${actor.name || '(unnamed)'}`);
    return;
  }
  const [templatePath, actorId, sourcePath, outputPath] = process.argv.slice(2);
  if (!outputPath || process.argv.length !== 6) throw new Error('Usage: node src/cli/cli.js <template.bcm4> <actor-id> <source.js> <output.bcm4>\n       node src/cli/cli.js --list-actors <template.bcm4>');
  if ([templatePath, sourcePath].some(input => path.resolve(input).toLowerCase() === path.resolve(outputPath).toLowerCase())) throw new Error('Output must differ from the input files');
  const project = JSON.parse(fs.readFileSync(templatePath, 'utf8'));
  const result = compile(project, actorId, fs.readFileSync(sourcePath, 'utf8'));
  fs.writeFileSync(outputPath, JSON.stringify(result), { flag: 'wx' });
  console.log(`Generated ${outputPath}. Experimental: editor import and runtime behavior are not yet verified.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
