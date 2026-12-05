'use strict';
const { compileWorkFile } = require('../project/work-project');
const { checkOutput, writeProject } = require('../publish/cdn-publish-file');
const { initWorkProject } = require('../project/init-work-project');

try {
  const args = process.argv.slice(2);
  const usage = 'Usage: node src/cli/work-project-cli.js init <new-directory> | build <work.json> <new-output.bcm4>';
  if (args[0] === 'init') {
    if (args.length !== 2) throw new Error(usage);
    console.log(`Created project ${initWorkProject(args[1])}`);
  } else {
    if (args[0] === 'build') args.shift();
    const [input, output] = args;
    if (args.length !== 2 || !input || !output) throw new Error(usage);
    checkOutput(output);
    const project = compileWorkFile(input, { output });
    writeProject(output, project);
    console.log(`Created ${output}`);
  }
} catch (error) { console.error(error.message); process.exitCode = 1; }
