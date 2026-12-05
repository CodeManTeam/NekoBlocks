'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { checkOutput, writeProject } = require('../publish/cdn-publish-file');

function checkBuildOutput(output, overwrite) {
  if (!overwrite) return checkOutput(output);
  if (typeof output !== 'string' || !output) throw new Error('Invalid output');
  let stat;
  try {
    stat = fs.lstatSync(output);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (stat && (!stat.isFile() || stat.isSymbolicLink()))
    throw new Error('Output must be a regular file');
  const directory = path.dirname(path.resolve(output));
  try {
    if (!fs.statSync(directory).isDirectory()) throw new Error();
    fs.accessSync(directory, fs.constants.W_OK);
  } catch {
    throw new Error('Output directory is unavailable');
  }
}
function writeBuildOutput(output, project, overwrite) {
  if (!overwrite) return writeProject(output, project);
  checkBuildOutput(output, true);
  const temp = path.join(
    path.dirname(path.resolve(output)),
    `.work-build-${randomUUID()}.tmp`,
  );
  let created = false,
    fd;
  try {
    fd = fs.openSync(temp, 'wx');
    created = true;
    fs.writeFileSync(fd, JSON.stringify(project) + '\n');
    fs.closeSync(fd);
    fd = undefined;
    fs.renameSync(temp, output);
    created = false;
  } finally {
    if (fd !== undefined)
      try {
        fs.closeSync(fd);
      } catch {}
    if (created)
      try {
        fs.unlinkSync(temp);
      } catch {}
  }
}
module.exports = { checkBuildOutput, writeBuildOutput };
