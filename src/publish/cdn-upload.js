'use strict';
const {randomUUID,createHash}=require('node:crypto');
const TOKEN_URL='https://open-service.codemao.cn/cdn/qi-niu/tokens/uploading';
const UPLOAD_URL='https://upload.qiniup.com';
function resources(project){
 const styles=project?.theatre?.styles;if(!styles||typeof styles!=='object'||Array.isArray(styles))throw new Error('Invalid project styles');
 const items=[];
 for(const [id,style] of Object.entries(styles)){
  if(!style||typeof style!=='object'||typeof style.url!=='string'||!style.url.startsWith('data:'))continue;
  const match=/^data:(image\/(?:png|jpeg|gif|bmp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(style.url);
  if(!match)throw new Error('Unsupported embedded image format');
  const encoded=match[2];if(encoded.length%4!==0||encoded.length>6990508)throw new Error('Invalid or oversized embedded image');
  const bytes=Buffer.from(encoded,'base64');if(!bytes.length||bytes.length>5242880||bytes.toString('base64')!==encoded)throw new Error('Invalid or oversized embedded image');
  items.push({id,mime:match[1],bytes,hash:createHash('sha256').update(match[1]).update(bytes).digest('hex')});
 }
 return items;
}
function credentials(session){if(!session||typeof session.cookie!=='string'||!session.cookie||session.cookie.length>16384||/[^\x20-\x7e]/.test(session.cookie)||!/^\d{1,20}$/.test(String(session.userId))||!/^\d{1,20}$/.test(String(session.workId)))throw new Error('Invalid session input');}
function cdnUrl(base,key){let u;try{u=new URL(base);}catch{throw new Error('Invalid CDN response');}if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/'||!(u.hostname==='static.bcmcdn.com'||u.hostname==='static.codemao.cn'||u.hostname==='static-codemao.codemao.cn'))throw new Error('Invalid CDN response');return `${u.origin}/${key}`;}
async function fetchTransport(url,options){return fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(20000)});}
async function uploadEmbeddedImages(project,session,{transport=fetchTransport}={}){
 credentials(session);const items=resources(project);const out=structuredClone(project),unique=new Map();
 for(const item of items){if(!unique.has(item.hash))unique.set(item.hash,item);}
 for(const item of unique.values()){
  const workId=/^0+$/.test(String(session.workId))?'1':session.workId;
  const raw=`web_2002_${session.userId}_${workId}_${Date.now()}_${randomUUID().slice(0,8)}`;
  const key=`kitten/${Buffer.from(raw,'ascii').toString('base64').replace(/\+/g,'-').replace(/\//g,'_')}`;
  const query=new URLSearchParams();query.append('filePaths',key);query.append('projectName','kitten_4');
  let data;
  try{const response=await transport(`${TOKEN_URL}?${query}`,{method:'GET',headers:{Cookie:session.cookie}});if(response.status!==200)throw 0;data=await response.json();}catch{throw new Error('CDN authorization request failed');}
  if(!data||!Array.isArray(data.tokens)||data.tokens.length!==1||typeof data.tokens[0]?.token!=='string'||!data.tokens[0].token||data.tokens[0].file_path!==key)throw new Error('Invalid CDN authorization response');
  const url=cdnUrl(data.bucket_url,key),form=new FormData();form.append('token',data.tokens[0].token);form.append('file',new Blob([item.bytes],{type:item.mime}),'image');form.append('key',key);
  try{const response=await transport(UPLOAD_URL,{method:'POST',body:form});if(response.status!==200)throw 0;}catch{throw new Error('CDN image upload failed');}
  item.url=url;
 }
 for(const item of items){const url=unique.get(item.hash).url;out.theatre.styles[item.id].url=url;out.theatre.styles[item.id].cdn_url=url;}
 return {project:out,uploaded:unique.size};
}
module.exports={uploadEmbeddedImages};
