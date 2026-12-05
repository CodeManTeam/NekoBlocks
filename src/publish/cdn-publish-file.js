'use strict';
const fs=require('node:fs');const path=require('node:path');const {randomUUID}=require('node:crypto');const {uploadEmbeddedImages}=require('./cdn-upload');
function absent(target){try{fs.lstatSync(target);return false;}catch(e){if(e.code==='ENOENT')return true;throw new Error('Cannot check output');}}
function checkOutput(output){
 if(typeof output!=='string'||!output)throw new Error('Invalid output');
 if(!absent(output))throw new Error('Output already exists');
 try{if(!fs.statSync(path.dirname(path.resolve(output))).isDirectory())throw 0;fs.accessSync(path.dirname(path.resolve(output)),fs.constants.W_OK);}catch{throw new Error('Output directory is unavailable');}
}
function writeProject(output,project){let temp,created=false,fd;
 try{temp=path.join(path.dirname(path.resolve(output)),`.cdn-output-${randomUUID()}.tmp`);fd=fs.openSync(temp,'wx');created=true;fs.writeFileSync(fd,JSON.stringify(project)+'\n');fs.closeSync(fd);fd=undefined;fs.linkSync(temp,output);}
 catch{throw new Error('Cannot create output');}finally{if(fd!==undefined)try{fs.closeSync(fd);}catch{}if(created)try{fs.unlinkSync(temp);}catch{}}
}
async function publishImagesToFile(input,output,session,options={}){
 if(typeof input!=='string'||typeof output!=='string'||path.resolve(input).toLowerCase()===path.resolve(output).toLowerCase())throw new Error('Output must differ from input');
 checkOutput(output);
 let project;try{project=JSON.parse(fs.readFileSync(input,'utf8'));}catch{throw new Error('Cannot read project');}
 const result=await uploadEmbeddedImages(project,session,options);writeProject(output,result.project);
 return {uploaded:result.uploaded};
}
module.exports={publishImagesToFile,checkOutput,writeProject};
