'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const {startProxy}=require('./proxy');
test('preview does not expose bridge key and other editor entries require it',async()=>{
 const upstream=http.createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end('<html><body></body></html>');});
 await new Promise(resolve=>upstream.listen(0,'127.0.0.1',resolve));
 const proxy=await startProxy(`http://127.0.0.1:${upstream.address().port}/kitten4/`);
 try{
  const entry=new URL(proxy.url);assert.equal((await fetch(entry.origin+'/kitten4/')).status,403);
  assert.equal((await fetch(entry.origin+'/kitten4/?__k4key=wrong')).status,403);
  assert.equal((await fetch(proxy.url)).status,200);
  const one=proxy.createPreview('{"n":1}'),two=proxy.createPreview('{"n":2}'),html=await (await fetch(one)).text();
  assert.ok(html.includes('"key":null'));assert.ok(!html.includes(proxy.key));
  for(const [url,expected] of [[one,1],[two,2]]){const token=new URL(url).searchParams.get('__k4preview');assert.equal((await (await fetch(entry.origin+'/__kitten4_preview/'+token)).json()).n,expected);}
  assert.equal((await fetch(entry.origin+'/kitten4/?__k4preview=wrong')).status,403);
  for(let i=0;i<18;i++) proxy.createPreview('{}');
  assert.throws(()=>proxy.createPreview('{}'),/预览缓存已满/);
  for(const [url,expected] of [[one,1],[two,2]]){const token=new URL(url).searchParams.get('__k4preview');assert.equal((await (await fetch(entry.origin+'/__kitten4_preview/'+token)).json()).n,expected);}
  const realNow=Date.now;
  try {
   Date.now=()=>realNow()+60*60*1000+1;
   assert.equal((await fetch(entry.origin+'/__kitten4_preview/'+new URL(one).searchParams.get('__k4preview'))).status,404);
   assert.equal((await fetch(one)).status,403);
   assert.doesNotThrow(()=>proxy.createPreview('{}'));
  } finally { Date.now=realNow; }
 } finally {proxy.server.close();upstream.close();}
});
