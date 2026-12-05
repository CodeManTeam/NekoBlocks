'use strict';
const http = require('node:http');
const https = require('node:https');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');

function startProxy(target) {
  const upstream = new URL(target);
  if (!['http:', 'https:'].includes(upstream.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(upstream.hostname) || upstream.username || upstream.password) throw new Error('目前仅支持本机 Kitten4 编辑器地址');
  const client = upstream.protocol === 'https:' ? https : http;
  const key = crypto.randomBytes(24).toString('hex');
  const previews = new Map();
  const previewExpiry=setInterval(()=>{const now=Date.now();for(const [token,item] of previews)if(item.expires<=now)previews.delete(token);},60_000);previewExpiry.unref();
  const messages = new EventEmitter();
  const queue = [];
  const bridge = fs.readFileSync(path.join(__dirname, 'bridge.js'), 'utf8');
  const server = http.createServer((req, res) => {
    const requestUrl = new URL(req.url, 'http://localhost');
    if (requestUrl.pathname === '/__kitten4_bridge/' + key) {
      if (req.method === 'GET') { const items = queue.splice(0); res.writeHead(200, {'Content-Type':'application/json','Cache-Control':'no-store'}); res.end(JSON.stringify(items)); return; }
      if (req.method === 'POST') { let chunks = [], size = 0; req.on('data', chunk => { size += chunk.length; if(size > 64 * 1024 * 1024) req.destroy(); else chunks.push(chunk); }); req.on('end', () => { try { const message=JSON.parse(Buffer.concat(chunks).toString('utf8')); if(typeof message.type !== 'string') throw new Error('Invalid message'); messages.emit('message',message); res.writeHead(204); res.end(); } catch { res.writeHead(400);res.end(); } }); return; }
      res.writeHead(405);res.end();return;
    }
    if (requestUrl.pathname.startsWith('/__kitten4_preview/')) {
      const token = requestUrl.pathname.slice('/__kitten4_preview/'.length);
      const item = previews.get(token);
      if (!item || item.expires<=Date.now()) { previews.delete(token);res.writeHead(404); res.end(); return; }
      if(req.method !== 'GET'){res.writeHead(405);res.end();return;}
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(item.data); return;
    }
    const isPreview = requestUrl.searchParams.has('__k4preview');
    if(req.method==='GET'&&requestUrl.pathname===upstream.pathname){
      const previewItem=previews.get(requestUrl.searchParams.get('__k4preview'));
      const allowed=isPreview?!!previewItem&&previewItem.expires>Date.now():requestUrl.searchParams.get('__k4key')===key;
      if(!allowed){res.writeHead(403,{'Cache-Control':'no-store'});res.end('Forbidden');return;}
    }
    requestUrl.searchParams.delete('__k4key'); requestUrl.searchParams.delete('__k4preview');
    const requestPath = requestUrl.pathname + requestUrl.search;
    const headers = { ...req.headers, host: upstream.host, 'accept-encoding': 'identity' };
    const proxy = client.request({ hostname: upstream.hostname, port: upstream.port, method: req.method, path: requestPath, headers }, response => {
      const isEntry = req.method === 'GET' && requestUrl.pathname === upstream.pathname && (response.headers['content-type'] || '').includes('text/html');
      if (!isEntry) { res.writeHead(response.statusCode || 502, response.headers); response.pipe(res); return; }
      let chunks = [], size = 0;
      response.on('data', c => { size += c.length; if (size > 4 * 1024 * 1024) { proxy.destroy(); res.destroy(); } else chunks.push(c); });
      response.on('end', () => {
        const css = isPreview
          ? '#kitten_header,#content_blockly,#content_stage,[class*="content_entity--"],[class*="screen_panel_container--"],[class*="footer--"]{display:none!important} html,body,#root{width:100%!important;height:100%!important;overflow:hidden!important} #stage-container{top:0!important;left:0!important;transform:none!important;width:100%!important;min-width:0!important;max-width:none!important;height:100%!important} #stage-container [class*="stage--"]{padding:0!important;height:100%!important} #stage-container [class*="stage_vertical_bg--"]{height:100%!important;background:transparent!important} #theatre-main{border:0!important;border-radius:0!important} #theater-panel{width:100%!important;height:100%!important;min-width:0!important;align-items:center!important} #theatre-main canvas{max-width:100%!important;max-height:100%!important;width:100%!important;height:100%!important;object-fit:contain}'
          : '#kitten_header,#stage-container,#content_stage{display:none!important} #content_draggable_wrap{height:100%!important}';
        const config = JSON.stringify({ key: isPreview ? null : key, preview: isPreview ? new URL(req.url, 'http://localhost').searchParams.get('__k4preview') : null }).replace(/</g, '\\u003c');
        const injection = `<style>${css} body:not(.kitten4-loaded) #root{visibility:hidden} #kitten4-status{position:fixed;inset:0;display:grid;place-items:center;background:#fff;color:#333;font:14px sans-serif;z-index:2147483647} body.kitten4-loaded #kitten4-status{display:none}</style><div id="kitten4-status">正在加载作品…</div><script>window.__kitten4BridgeConfig=${config};${bridge.replace(/<\/script/gi, '<\\/script')}</script>`;
        const html = Buffer.concat(chunks).toString('utf8').replace('</body>', injection + '</body>');
        const out = { ...response.headers }; delete out['content-length']; delete out['content-encoding']; delete out['content-security-policy']; delete out['x-frame-options']; delete out.etag;
        res.writeHead(response.statusCode || 200, out); res.end(html);
      });
    });
    proxy.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end('Kitten4 editor unavailable'); });
    req.pipe(proxy);
  });
  server.on('close',()=>{clearInterval(previewExpiry);previews.clear();});
  return new Promise((resolve,reject) => { server.once('error',reject); server.listen(0,'127.0.0.1',() => {
    const base = `http://127.0.0.1:${server.address().port}${upstream.pathname}`;
    resolve({ server, key, url: `${base}?__k4key=${key}`, onMessage(listener) { messages.on('message',listener); }, post(message) { queue.push(message); }, releasePreview(url) { const token=new URL(url).searchParams.get('__k4preview'); if(token) previews.delete(token); }, createPreview(data) {
      const now=Date.now(); let size=Buffer.byteLength(data);
      for(const [token,item] of previews) { if(item.expires<=now) previews.delete(token); else size+=Buffer.byteLength(item.data); }
      if(previews.size>=20 || size>256*1024*1024) throw new Error('预览缓存已满，请稍后重试或关闭作品以释放缓存');
      const token=crypto.randomBytes(24).toString('hex'); previews.set(token,{data,expires:now+60*60*1000}); return `${base}?__k4preview=${token}`;
    } });
  }); });
}
module.exports = { startProxy };
