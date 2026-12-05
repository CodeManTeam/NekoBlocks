const fs = require('node:fs');
const [input, output] = process.argv.slice(2);
if (!input || !output) throw Error('Usage: node local-background.js input.bcm4 output.bcm4');
const project = JSON.parse(fs.readFileSync(input, 'utf8'));
for (const scene of Object.values(project.theatre.scenes)) {
  project.theatre.styles[scene.current_style_id].url = 'http://127.0.0.1:18766/background.png';
}
fs.writeFileSync(output, JSON.stringify(project), {flag: 'wx'});
