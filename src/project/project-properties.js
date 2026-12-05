'use strict';

// Edits only known project metadata. The input project is never mutated.
const entityKeys=['name','x','y','scale','rotation','rotation_type','visible','draggable'];
const variableKeys=['value','visible','theme','scale','position','offset'];
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&Object.getPrototypeOf(value)===Object.prototype;
function keys(value,allowed,label){if(!plain(value))throw new Error(`${label} must be an object`);for(const key of Object.keys(value))if(!allowed.includes(key))throw new Error(`Unsupported ${label} field ${key}`);}
function number(value,label,min,max,integer=false){if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max||(integer&&!Number.isInteger(value)))throw new Error(`Invalid ${label}`);}
function name(value,label){if(typeof value!=='string'||!value.trim()||value.length>256)throw new Error(`Invalid ${label}`);}
function point(value,label){keys(value,['x','y'],label);if(!Object.hasOwn(value,'x')||!Object.hasOwn(value,'y'))throw new Error(`${label} requires x and y`);number(value.x,`${label}.x`,-1000000,1000000);number(value.y,`${label}.y`,-1000000,1000000);}
const scalar=value=>value===null||typeof value==='string'||typeof value==='boolean'||typeof value==='number'&&Number.isFinite(value);
function exportProperties(project){
 if(!plain(project)||!plain(project.theatre)||!plain(project.theatre.actors)||!plain(project.theatre.scenes)||!plain(project.variables))throw new Error('Invalid project metadata');
 const entities=[];
 for(const kind of ['actors','scenes'])for(const [id,item] of Object.entries(project.theatre[kind])){
  const allowed=[...entityKeys,...(kind==='actors'?['lock']:['screen_name'])];
  entities.push({kind,id,...Object.fromEntries(allowed.filter(key=>Object.hasOwn(item,key)).map(key=>[key,structuredClone(item[key])]))});
 }
 const variables=Object.entries(project.variables).map(([id,item])=>({id,...Object.fromEntries(variableKeys.filter(key=>Object.hasOwn(item,key)).map(key=>[key,['position','offset'].includes(key)&&plain(item[key])?Object.fromEntries(['x','y'].filter(k=>Object.hasOwn(item[key],k)).map(k=>[k,structuredClone(item[key][k])])):structuredClone(item[key])]))}));
 return {version:1,...(plain(project.size)?{size:Object.fromEntries(['width','height'].filter(key=>Object.hasOwn(project.size,key)).map(key=>[key,project.size[key]]))}:{}),entities,variables};
}
// Read-only descriptors help clients build forms without embedding project contents in a schema.
function describeProperties(project){
 const manifest=exportProperties(project);
 const schema={
  size:{width:{type:'integer',minimum:1,maximum:8192},height:{type:'integer',minimum:1,maximum:8192}},
  entity:{name:{type:'string',minLength:1,maxLength:256},screen_name:{type:'string',minLength:1,maxLength:256,kinds:['scenes']},x:{type:'number',minimum:-1000000,maximum:1000000},y:{type:'number',minimum:-1000000,maximum:1000000},scale:{type:'number',minimum:0,maximum:10000},rotation:{type:'number',minimum:-1000000,maximum:1000000,unit:'radians'},rotation_type:{type:'integer',enum:[0,1,2]},visible:{type:'boolean'},draggable:{type:'boolean'},lock:{type:'boolean',kinds:['actors']}},
  variable:{value:{type:'scalar-or-scalar-array',scalarTypes:['string','number','boolean','null'],maxItems:100000},visible:{type:'boolean'},theme:{type:'string',enum:['common','score','pure']},scale:{type:'number',minimum:0.01,maximum:100},position:{type:'point',minimum:-1000000,maximum:1000000},offset:{type:'point',minimum:-1000000,maximum:1000000}}
 };
 return {version:1,schema,size:manifest.size,entities:manifest.entities.map(({kind,id,...properties})=>({kind,id,properties})),variables:manifest.variables.map(({id,...properties})=>{const variable=project.variables[id];return {id,name:variable.name,type:variable.type,global:!!variable.is_global,...(!variable.is_global?{entityId:variable.current_entity}:{}),properties};})};
}
function applyProperties(project,patch){
 keys(patch,['version','size','entities','variables'],'manifest');
 if(patch.version!==1)throw new Error('Unsupported properties manifest version');
 if(!plain(project)||!plain(project.theatre)||!plain(project.theatre.actors)||!plain(project.theatre.scenes)||!plain(project.variables))throw new Error('Invalid project metadata');
 const out=structuredClone(project);
 if(Object.hasOwn(patch,'size')){keys(patch.size,['width','height'],'size');if(!plain(out.size))throw new Error('Project has no size');for(const key of Object.keys(patch.size)){number(patch.size[key],`size.${key}`,1,8192,true);out.size[key]=patch.size[key];}}
 if(Object.hasOwn(patch,'entities')){
  if(!Array.isArray(patch.entities))throw new Error('entities must be an array');const seen=new Set();
  for(const entry of patch.entities){
   keys(entry,['kind','id',...entityKeys,'lock','screen_name'],'entity');
   if(!['actors','scenes'].includes(entry.kind)||typeof entry.id!=='string'||!Object.hasOwn(out.theatre[entry.kind],entry.id))throw new Error('Unknown entity');
   const key=`${entry.kind}/${entry.id}`;if(seen.has(key))throw new Error(`Duplicate entity ${key}`);seen.add(key);
   if(entry.kind==='actors'&&Object.hasOwn(entry,'screen_name')||entry.kind==='scenes'&&Object.hasOwn(entry,'lock'))throw new Error(`Invalid field for ${entry.kind}`);
   for(const field of Object.keys(entry).filter(k=>!['kind','id'].includes(k))){const value=entry[field];
    if(['name','screen_name'].includes(field))name(value,field);
    else if(['x','y','rotation'].includes(field))number(value,field,-1000000,1000000);
    else if(field==='scale')number(value,field,0,10000);
    else if(field==='rotation_type'){if(![0,1,2].includes(value))throw new Error('Invalid rotation_type');}
    else if(typeof value!=='boolean')throw new Error(`Invalid ${field}`);
    out.theatre[entry.kind][entry.id][field]=value;
   }
  }
 }
 if(Object.hasOwn(patch,'variables')){
  if(!Array.isArray(patch.variables))throw new Error('variables must be an array');const seen=new Set();
  for(const entry of patch.variables){keys(entry,['id',...variableKeys],'variable');
   if(typeof entry.id!=='string'||!Object.hasOwn(out.variables,entry.id))throw new Error('Unknown variable');
   if(seen.has(entry.id))throw new Error(`Duplicate variable ${entry.id}`);seen.add(entry.id);
   const variable=out.variables[entry.id];if(!plain(variable)||!['any','list'].includes(variable.type))throw new Error('Unsupported variable type');
   for(const field of Object.keys(entry).filter(k=>k!=='id')){const value=entry[field];
    if(field==='value'){if(variable.type==='list'?(!Array.isArray(value)||value.length>100000||!value.every(scalar)):!scalar(value))throw new Error(`Invalid value for ${entry.id}`);}
    else if(field==='visible'){if(typeof value!=='boolean')throw new Error('Invalid variable visible');}
    else if(field==='theme'){if(!['common','score','pure'].includes(value))throw new Error('Invalid variable theme');}
    else if(field==='scale')number(value,'variable scale',0.01,100);
    else point(value,field);
    variable[field]=['position','offset'].includes(field)&&plain(variable[field])?{...variable[field],...structuredClone(value)}:structuredClone(value);
   }
  }
 }
 return out;
}
module.exports={exportProperties,describeProperties,applyProperties};
