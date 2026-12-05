const fs = require('node:fs');
const [input, output] = process.argv.slice(2);
if (!input || !output) throw Error('Usage: node use-local-assets.js input.bcm4 output.bcm4');
const project = JSON.parse(fs.readFileSync(input, 'utf8'));
const names = { '小蛇': 'snake.png', '星光果实': 'food.png', '草地棋盘': 'background.png' };
for (const entity of [...Object.values(project.theatre.actors), ...Object.values(project.theatre.scenes)]) {
  if (names[entity.name]) project.theatre.styles[entity.current_style_id].url = `http://127.0.0.1:18765/${names[entity.name]}`;
}
fs.writeFileSync(output, JSON.stringify(project), { flag: 'wx' });
