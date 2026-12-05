'use strict';
const fs = require('node:fs');
const path = require('node:path');

function initWorkProject(directory) {
  if (typeof directory !== 'string' || !directory.trim()) throw new Error('Project directory is required');
  const root = path.resolve(directory);
  const name = path.basename(root);
  if (!name.trim() || name.length > 200) throw new Error('Invalid project directory name');
  // mkdir without recursive ensures existing user directories are never overwritten.
  fs.mkdirSync(root);
  try {
    for (const dir of ['actors', 'scenes', 'assets', 'output']) fs.mkdirSync(path.join(root, dir));
    const work = {
      version: 1, name, size: { width: 960, height: 720 },
      variables: [{ name: 'score', value: 0, visible: true, theme: 'score' }],
      scenes: [{ name: 'Main', file: 'scenes/main.kitten.js', actors: [{ name: 'Player', file: 'actors/player.kitten.js' }] }]
    };
    fs.writeFileSync(path.join(root, 'work.json'), JSON.stringify(work, null, 2) + '\n', { flag: 'wx' });
    fs.writeFileSync(path.join(root, 'scenes', 'main.kitten.js'), 'onStart(() => {\n});\n', { flag: 'wx' });
    fs.writeFileSync(path.join(root, 'actors', 'player.kitten.js'), 'onStart(() => {\n  score = 1;\n});\n', { flag: 'wx' });
  } catch (error) {
    throw new Error(`Could not finish creating ${root}; the new directory may be incomplete: ${error.message}`);
  }
  return root;
}
module.exports = { initWorkProject };
