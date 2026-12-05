const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const {spawnSync}=require('node:child_process');
test('project CLI uploads only after compilation and preflight, using stdin credentials',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kitten-cdn-cli-'));
 try{
  const source=path.join(dir,'actor.js'),template=path.join(dir,'template.bcm4'),manifest=path.join(dir,'project.json'),output=path.join(dir,'out.bcm4');
  const project={variables:{},theatre:{styles:{s:{id:'s',url:'data:image/png;base64,aGVsbG8='}},actors:{a:{block_data_json:{blocks:{},connections:{},comments:{}}}},scenes:{}}};
  fs.writeFileSync(template,JSON.stringify(project));fs.writeFileSync(source,'onStart(() => {});');fs.writeFileSync(manifest,JSON.stringify({version:1,entities:[{kind:'actors',id:'a',file:'actor.js'}]}));
  const run=(upload=true,fail=false)=>spawnSync(process.execPath,['--require',path.join(__dirname,'../fixtures/cdn-cli-mock.js'),path.join(__dirname,'../src/cli/javascript-project-cli.js'),...(upload?['--upload-images']:[]),template,manifest,output],{encoding:'utf8',input:JSON.stringify({cookie:'session=test-secret',userId:'123',workId:'456'}),env:{...process.env,KITTEN_TEST_UPLOAD_FAIL:fail?'1':'0'}});
  let result=run(false);assert.equal(result.status,0);assert.match(result.stdout,/MOCK_CALLS=0/);assert.match(JSON.parse(fs.readFileSync(output,'utf8')).theatre.styles.s.url,/^data:/);fs.unlinkSync(output);
  fs.writeFileSync(source,'onStart(() => { while (true) {} });');result=run();assert.notEqual(result.status,0);assert.match(result.stdout,/MOCK_CALLS=0/);assert.equal(fs.existsSync(output),false);fs.writeFileSync(source,'onStart(() => {});');
  fs.writeFileSync(output,'preserve');result=run();assert.notEqual(result.status,0);assert.match(result.stdout,/MOCK_CALLS=0/);assert.equal(fs.readFileSync(output,'utf8'),'preserve');fs.unlinkSync(output);
  result=run(true,true);assert.notEqual(result.status,0);assert.match(result.stdout,/MOCK_CALLS=2/);assert.equal(fs.existsSync(output),false);assert.doesNotMatch(result.stderr+result.stdout,/test-secret|test-upload-secret/);
  result=run();assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/MOCK_CALLS=2/);const text=fs.readFileSync(output,'utf8'),out=JSON.parse(text);assert.match(out.theatre.styles.s.url,/^https:\/\/static\.codemao\.cn\/kitten\//);assert.equal(out.theatre.styles.s.cdn_url,out.theatre.styles.s.url);assert.doesNotMatch(text+result.stdout+result.stderr,/test-secret|test-upload-secret/);assert.equal(JSON.parse(fs.readFileSync(template,'utf8')).theatre.styles.s.url,project.theatre.styles.s.url);assert.deepEqual(fs.readdirSync(dir).sort(),['actor.js','out.bcm4','project.json','template.bcm4']);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
