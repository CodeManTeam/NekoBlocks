const fs = require('node:fs');
const [input, output] = process.argv.slice(2);
const p = JSON.parse(fs.readFileSync(input, 'utf8'));
const assets = { '控制台': 'snake.png', '信标': 'food.png', '草地棋盘': 'background.png' };
for (const e of [...Object.values(p.theatre.actors), ...Object.values(p.theatre.scenes)]) {
  if (assets[e.name]) p.theatre.styles[e.current_style_id].url = 'http://127.0.0.1:18765/' + assets[e.name];
}
fs.writeFileSync(output, JSON.stringify(p), { flag: 'wx' });
