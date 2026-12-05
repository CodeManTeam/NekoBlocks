const fs = require('node:fs');
const path = require('node:path');
const { exportProject, buildProject } = require('../project/workspace-project');

try {
  const [command, input, directory, output] = process.argv.slice(2);
  if (command === 'export' && input && directory && !output) {
    const project = JSON.parse(fs.readFileSync(input, 'utf8'));
    const manifest = exportProject(project, directory);
    console.log(`Exported ${manifest.workspaces.length} workspaces to ${directory}`);
  } else if (command === 'build' && input && directory && output && process.argv.length === 6) {
    if (path.resolve(input).toLowerCase() === path.resolve(output).toLowerCase()) throw new Error('Output must differ from template');
    const project = buildProject(JSON.parse(fs.readFileSync(input, 'utf8')), directory);
    fs.writeFileSync(output, JSON.stringify(project), { flag: 'wx' });
    console.log(`Built ${output}`);
  } else {
    throw new Error('Usage: node src/cli/workspace-cli.js export <template.bcm4> <new-directory>\n       node src/cli/workspace-cli.js build <template.bcm4> <directory> <new-output.bcm4>');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
