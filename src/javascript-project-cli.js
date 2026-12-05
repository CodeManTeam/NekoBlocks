const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { compileJavaScriptProject } = require('./javascript-project');

try {
  const [templatePath, manifestPath, outputPath] = process.argv.slice(2);
  if (!templatePath || !manifestPath || !outputPath || process.argv.length !== 5) throw new Error('Usage: node src/javascript-project-cli.js <template.bcm4> <project.json> <new-output.bcm4>');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (manifest.version !== 1 || !Array.isArray(manifest.entities)) throw new Error('Project manifest requires version 1 and entities');
  const base = path.dirname(path.resolve(manifestPath));
  const entries = manifest.entities.map(entry => {
    if (!entry || typeof entry.file !== 'string' || !entry.file) throw new Error('Each entity requires a source file');
    const sourcePath = path.resolve(base, entry.file);
    if (sourcePath.toLowerCase() === path.resolve(outputPath).toLowerCase()) throw new Error('Output must differ from source files');
    return { kind: entry.kind, id: entry.id, source: fs.readFileSync(sourcePath, 'utf8'), label: entry.file };
  });
  if ([templatePath, manifestPath].some(input => path.resolve(input).toLowerCase() === path.resolve(outputPath).toLowerCase())) throw new Error('Output must differ from inputs');
  const template = JSON.parse(fs.readFileSync(templatePath, 'utf8'));
  const result = compileJavaScriptProject(template, entries);
  const temporary = path.join(path.dirname(path.resolve(outputPath)), `.kitten-${randomUUID()}.tmp`);
  try {
    fs.writeFileSync(temporary, JSON.stringify(result), { flag: 'wx' });
    fs.linkSync(temporary, outputPath);
  } finally {
    if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
  }
  console.log(`Compiled ${entries.length} entities to ${outputPath}`);
} catch (error) { console.error(error.message); process.exitCode = 1; }
