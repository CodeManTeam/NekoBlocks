'use strict';
const {createHash}=require('node:crypto');
const {isDeepStrictEqual}=require('node:util');
const {compileSource}=require('../compiler/source-compiler');
const {validateWorkspace}=require('./workspace-project');
function ids(kind,id){return ['start','effect','number'].map(label=>{const h=createHash('sha256').update(`code-to-kitten/runtime-transparency/v1/${kind}/${id}/${label}`).digest('hex');return `${h.slice(0,8)}-${h.slice(8,12)}-5${h.slice(13,16)}-a${h.slice(17,20)}-${h.slice(20,32)}`;});}
function generated(project,kind,id,value){
 const source={version:1,variables:[],entities:[{kind,id,scripts:[{event:'start',body:[{type:'setEffect',scope:'1',value:{type:'number',value}}]}]}]};
 const workspace=compileSource(project,source,{scoped:true}).theatre[kind][id].block_data_json;
 const old=Object.keys(workspace.blocks), stable=ids(kind,id);let json=JSON.stringify(workspace);
 for(let i=0;i<3;i++)json=json.split(old[i]).join(stable[i]);return JSON.parse(json);
}
function inspect(project,kind,id){
 if(!['actors','scenes'].includes(kind)||typeof id!=='string'||!Object.hasOwn(project.theatre?.[kind]||{},id))throw new Error('Unknown entity');
 const entity=project.theatre[kind][id];
 const w=entity.block_data_json;if(!w||!w.blocks||!w.connections||!w.comments)throw new Error('Invalid workspace');
 const [start,effect,num]=ids(kind,id), all=[start,effect,num], present=all.some(key=>Object.hasOwn(w.blocks,key)||Object.hasOwn(w.connections,key));
 if(!present){for(const children of Object.values(w.connections))if(Object.keys(children).some(key=>all.includes(key)))throw new Error('Runtime transparency IDs are already referenced');return null;}
 if(!all.every(key=>Object.hasOwn(w.blocks,key)&&Object.hasOwn(w.connections,key)))throw new Error('Runtime transparency blocks are incomplete or IDs collide');
 const raw=w.blocks[num].fields?.NUM,value=Number(raw);
 if(typeof raw!=='string'||!Number.isInteger(value)||value<0||value>100||String(value)!==raw)throw new Error('Runtime transparency value was edited; manage its script manually');
 const expected=generated(project,kind,id,value);
 for(const key of all){const actual=structuredClone(w.blocks[key]), want=expected.blocks[key];delete actual.location;delete want.location;if(!isDeepStrictEqual(actual,want)||!isDeepStrictEqual(w.connections[key],expected.connections[key]))throw new Error('Runtime transparency script was edited; manage it manually');}
 for(const [parent,children] of Object.entries(w.connections))if(!all.includes(parent)&&Object.keys(children).some(key=>all.includes(key)))throw new Error('Runtime transparency script is connected to another script');
 for(const block of Object.values(w.blocks))if(!all.includes(block.id)&&all.includes(block.parent_id))throw new Error('Runtime transparency script has extra attached blocks');
 return value;
}
function setRuntimeTransparency(project,kind,id,value){
 if(!['actors','scenes'].includes(kind)||typeof id!=='string'||!Object.hasOwn(project.theatre?.[kind]||{},id))throw new Error('Unknown entity');
 if(value!==null&&(!Number.isInteger(value)||value<0||value>100))throw new Error('Runtime transparency must be an integer from 0 to 100, or null');
 const previous=inspect(project,kind,id),out=structuredClone(project),w=out.theatre[kind][id].block_data_json,all=ids(kind,id);
 if(previous!==null){for(const key of all){delete w.blocks[key];delete w.connections[key];}}
 if(value!==null){const fresh=generated(project,kind,id,value);if(previous!==null)fresh.blocks[all[0]].location=structuredClone(project.theatre[kind][id].block_data_json.blocks[all[0]].location);for(const key of all){w.blocks[key]=fresh.blocks[key];w.connections[key]=fresh.connections[key];}}
 validateWorkspace(w,`${kind}/${id}`);return out;
}
module.exports={setRuntimeTransparency,inspectRuntimeTransparency:inspect};
