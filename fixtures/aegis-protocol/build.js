'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {applyAssetOperations,listAssets}=require('../../src/project/project-assets');
const {compileJavaScriptProject}=require('../../src/compiler/javascript-project');
const base=__dirname;
const [input,output]=process.argv.slice(2);
if (!input || !output || process.argv.length!==4) throw Error('用法: node build.js <模板.bcm4> <新作品.bcm4>');
let project=JSON.parse(fs.readFileSync(input,'utf8').replace(/^\uFEFF/,''));
const scene=listAssets(project).scenes.find(s=>s.actors.length);
if(!scene) throw Error('模板需要一个带角色和造型的屏幕');
const sceneId=scene.id, coreId=scene.actors[0].id;
for(const kind of ['actors','scenes']) for(const item of Object.values(project.theatre[kind])) item.block_data_json={blocks:{},connections:{},comments:{}};
for(const id of Object.keys(project.theatre.actors)) if(id!==coreId) project=applyAssetOperations(project,[{type:'removeActor',entityId:id}]).project;
for(const id of [...project.theatre.scenes_order]) if(id!==sceneId) project=applyAssetOperations(project,[{type:'removeScene',entityId:id}]).project;
const actors=[{id:coreId,name:'反应堆',image:'core.png'}];
for(const [name,image] of [['赤色入侵者','red.png'],['金色入侵者','gold.png'],['紫色入侵者','violet.png']]){
 const result=applyAssetOperations(project,[{type:'addActor',templateId:coreId,sceneId,name}]);project=result.project;actors.push({id:result.results[0].id,name,image});
}
project.theatre.actors[coreId].name='反应堆';
for(const [kind,id,file] of [['scenes',sceneId,'stage.png'],...actors.map(a=>['actors',a.id,a.image])]){
 const dataUrl='data:image/png;base64,'+fs.readFileSync(path.join(base,'assets',file)).toString('base64');
 const styleId=project.theatre[kind][id].current_style_id;
 project=applyAssetOperations(project,[{type:'replaceStyleImage',kind,entityId:id,styleId,dataUrl}]).project;
}
const entries=[{kind:'actors',id:coreId,source:fs.readFileSync(path.join(base,'director.js'),'utf8'),label:'director.js'}];
for(const [i,a] of actors.slice(1).entries()){
 const source=fs.readFileSync(path.join(base,`intruder-${i+1}.js`),'utf8');
 entries.push({kind:'actors',id:a.id,source,label:a.name});
}
project=compileJavaScriptProject(project,entries);
for(const [name,x,y] of [['护盾',-225,145],['拦截',-110,145],['剩余时间',5,145],['威胁等级',120,145]]){
 const variable=Object.values(project.variables).find(v=>v.name===name);
 if(!variable) throw Error(`缺少变量 ${name}`);
 variable.visible=true;variable.position={x,y};
}
fs.writeFileSync(output,JSON.stringify(project),{flag:'wx'});
console.log(`已生成 ${output}，${actors.length} 个角色`);
