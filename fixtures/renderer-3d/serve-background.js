const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
http.createServer((req, res) => {
  if ((req.url || '').split('?')[0] !== '/background.png') { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': 'image/png', 'Access-Control-Allow-Origin': '*' });
  fs.createReadStream(path.join(__dirname, 'assets/background.png')).pipe(res);
}).listen(18766, '127.0.0.1', () => console.log('3D 背景服务已启动，保持此窗口打开。'));
