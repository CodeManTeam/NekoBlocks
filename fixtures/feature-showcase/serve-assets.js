const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const files = new Set(['snake.png', 'food.png', 'background.png']);
http.createServer((req, res) => {
  const name = (req.url || '').split('?')[0].slice(1);
  if (!files.has(name)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': 'image/png', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
  fs.createReadStream(path.join(__dirname, 'assets', name)).pipe(res);
}).listen(18765, '127.0.0.1', () => console.log('图片服务运行中：http://127.0.0.1:18765/'));
