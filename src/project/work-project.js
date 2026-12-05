'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createStageProject } = require('./stage-project');

function compileWorkFile(input, options = {}) {
  const inputPath = path.resolve(input);
  const outputPath = options.output && path.resolve(options.output);
  const samePath = (a, b) => process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
  if (outputPath && samePath(inputPath, outputPath)) throw new Error('Output must differ from input');
  const read = (file, binary) => {
    const resolved = path.resolve(path.dirname(inputPath), file);
    if (outputPath && samePath(resolved, outputPath)) throw new Error('Output must differ from source or image files');
    if (options.beforeRead) options.beforeRead(resolved);
    return binary ? fs.readFileSync(resolved) : fs.readFileSync(resolved, 'utf8');
  };
  if (options.beforeRead) options.beforeRead(inputPath);
  const config = JSON.parse(fs.readFileSync(inputPath, 'utf8').replace(/^\uFEFF/, ''));
  return createStageProject(config, file => read(file, false), file => read(file, true));
}
module.exports = { compileWorkFile };
