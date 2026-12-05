'use strict';
// Loaded only by the test process with Node's --require; production endpoints stay fixed.
let calls=0,key;
global.fetch=async(url,opt)=>{
 calls++;
 if(opt.method==='GET'){
  const u=new URL(url);if(u.origin!=='https://open-service.codemao.cn'||u.pathname!=='/cdn/qi-niu/tokens/uploading'||u.searchParams.get('projectName')!=='kitten_4'||opt.headers.Cookie!=='session=test-secret'||opt.redirect!=='error')throw new Error('Invalid mock authorization request');
  key=u.searchParams.get('filePaths');return {status:200,json:async()=>({bucket_url:'https://static.codemao.cn/',tokens:[{token:'test-upload-secret',file_path:key}]})};
 }
 if(url!=='https://upload.qiniup.com'||opt.method!=='POST'||opt.redirect!=='error'||opt.body.get('token')!=='test-upload-secret'||opt.body.get('key')!==key)throw new Error('Invalid mock upload request');
 return {status:process.env.KITTEN_TEST_UPLOAD_FAIL==='1'?503:200};
};
process.on('exit',()=>process.stdout.write(`MOCK_CALLS=${calls}\n`));
