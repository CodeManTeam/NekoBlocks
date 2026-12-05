'use strict';
const { createStageProject } = require('./project/stage-project');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../fixtures/stage-demo');
process.on('message', ({ sources }) => {
  try {
    const config = JSON.parse(fs.readFileSync(path.join(root, 'work.json'), 'utf8'));
    const project = createStageProject(config, file => {
      if (!Object.hasOwn(sources, file)) throw new Error(`Unknown source: ${file}`);
      return sources[file];
    });
    process.send({ project });
  } catch (error) { process.send({ error: error.message }); }
});


