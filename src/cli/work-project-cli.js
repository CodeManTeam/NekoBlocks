'use strict';
const { compileWorkFile } = require('../project/work-project');
const {
  checkBuildOutput,
  writeBuildOutput,
} = require('../project/build-output');
const { initWorkProject } = require('../project/init-work-project');

try {
  const args = process.argv.slice(2);
  const usage =
    'Usage: node src/cli/work-project-cli.js init <new-directory> | build [--overwrite] <work.json> <output.bcm4>';
  if (args[0] === 'init') {
    if (args.length !== 2) throw new Error(usage);
    console.log(`Created project ${initWorkProject(args[1])}`);
  } else {
    if (args[0] === 'build') args.shift();
    const flags = args.filter((value) => value === '--overwrite');
    if (flags.length > 1) throw new Error(usage);
    const overwrite = flags.length === 1;
    const positional = args.filter((value) => value !== '--overwrite');
    const [input, output] = positional;
    if (
      positional.length !== 2 ||
      !input ||
      !output ||
      positional.some((value) => value.startsWith('--'))
    )
      throw new Error(usage);
    checkBuildOutput(output, overwrite);
    const project = compileWorkFile(input, { output });
    writeBuildOutput(output, project, overwrite);
    console.log(`Created ${output}`);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
