'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { fork } = require('node:child_process');
const root = path.join(__dirname, '..');
const example = path.join(root, 'fixtures/stage-demo');
const port = Number(process.env.PORT || 4174);
let busy = false;
const send = (res, status, body, type = 'application/json; charset=utf-8') => { res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(typeof body === 'string' ? body : JSON.stringify(body)); };
const server = http.createServer((req, res) => {
  const host = `127.0.0.1:${port}`;
  if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== `http://${host}`)) return send(res, 403, { error: 'Invalid origin or host' });
  if (req.method === 'GET' && req.url === '/api/example') {
    const config = JSON.parse(fs.readFileSync(path.join(example, 'work.json'), 'utf8'));
    const sources = Object.fromEntries(config.scenes.flatMap(s => [s.file, ...s.actors.map(a => a.file)]).filter(Boolean).map(file => [file, fs.readFileSync(path.join(example, file), 'utf8')]));
    return send(res, 200, { config, sources });
  }
  if (req.method === 'POST' && req.url === '/api/build') {
    if (req.headers.origin !== `http://${host}` || !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) return send(res, 403, { error: 'Same-origin JSON required' });
    if (busy) return send(res, 429, { error: '已有构建正在进行，请稍后重试。' });
    let chunks = [], size = 0, tooLarge = false;
    req.on('data', chunk => { size += chunk.length; if (size > 262144) { tooLarge = true; chunks = []; } else if (!tooLarge) chunks.push(chunk); });
    req.on('end', () => {
      if (tooLarge) return send(res, 413, { error: '输入超过 256 KiB。' });
      let sources;
      try { sources = JSON.parse(Buffer.concat(chunks).toString()).sources; } catch { return send(res, 400, { error: '无效 JSON。' }); }
      if (!sources || typeof sources !== 'object' || Array.isArray(sources) || Object.keys(sources).sort().join(',') !== 'item.js,player.js' || Object.values(sources).some(s => typeof s !== 'string' || Buffer.byteLength(s) > 100000)) return send(res, 400, { error: '示例脚本不完整或过大。' });
      busy = true;
      const child = fork(path.join(root, 'src/web-build-worker.js'), [], { execArgv: ['--max-old-space-size=256'], stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
      let done = false;
      const finish = (status, data) => { if (done) return; done = true; clearTimeout(timer); busy = false; child.kill(); if (!res.destroyed) send(res, status, data); };
      const timer = setTimeout(() => finish(408, { error: '构建超时（10 秒）。' }), 10000);
      child.on('message', result => finish(result.error ? 422 : 200, result));
      child.on('error', () => finish(500, { error: '无法启动构建进程。' }));
      child.on('exit', () => finish(500, { error: '构建进程意外退出。' }));
      child.send({ sources });
    });
    return;
  }
  const files = { '/': ['index.html', 'text/html; charset=utf-8'], '/app.js': ['app.js', 'text/javascript; charset=utf-8'], '/style.css': ['style.css', 'text/css; charset=utf-8'] };
  if (req.method === 'GET' && files[req.url]) return send(res, 200, fs.readFileSync(path.join(root, 'web', files[req.url][0]), 'utf8'), files[req.url][1]);
  send(res, 404, { error: 'Not found' });
});
server.listen(port, '127.0.0.1', () => console.log(`Code to Kitten: http://127.0.0.1:${port}`));
