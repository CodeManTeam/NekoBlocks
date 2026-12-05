'use strict';
async function readSession(input=process.stdin){let size=0,parts=[];for await(const chunk of input){size+=chunk.length;if(size>20000)throw new Error('Invalid session input');parts.push(chunk);}try{return JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{throw new Error('Invalid session input');}}
module.exports={readSession};
