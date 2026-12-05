'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createStageProject } = require('./stage-project');
const { compileJavaScriptProject, validateCompilerOptions } = require('../compiler/javascript-project');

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
  const compilerOptions = validateCompilerOptions(config.compiler === undefined ? {} : config.compiler);
  if (config.format === 'kitten4-project' && config.template) {
    if (config.template !== 'template.bcm4') throw new Error('Unsupported imported project template path');
    const templatePath = path.join(path.dirname(inputPath), config.template);
    if (outputPath && samePath(templatePath, outputPath)) throw new Error('Output must differ from template');
    if (options.beforeRead) options.beforeRead(templatePath);
    const template = JSON.parse(fs.readFileSync(templatePath, 'utf8').replace(/^\uFEFF/, ''));
    if (!Array.isArray(config.entities) || !config.entities.length) throw new Error('kitten4-project requires entities');
    const seen = new Set(), entries = [];
    for (const entry of config.entities) {
      if (!entry || !['actors', 'scenes'].includes(entry.kind) || typeof entry.id !== 'string' || !['blocks', 'code'].includes(entry.mode) || !template.theatre?.[entry.kind]?.[entry.id])
        throw new Error('Imported project entity or mode does not match template');
      const key = `${entry.kind}/${entry.id}`;
      if (seen.has(key)) throw new Error(`Duplicate imported entity ${key}`);
      seen.add(key);
      if (entry.mode === 'code') {
        if (typeof entry.file !== 'string' || !entry.file) throw new Error(`Code-mode entity ${key} requires a source file`);
        entries.push({ kind: entry.kind, id: entry.id, source: read(entry.file, false), label: entry.file });
      }
    }
    if (!entries.length && compilerOptions.byteMemories?.length) throw new Error('byteMemories requires at least one code-mode entity');
    return entries.length ? compileJavaScriptProject(template, entries, compilerOptions) : template;
  }
  return createStageProject(config, file => read(file, false), file => read(file, true));
}
module.exports = { compileWorkFile };
