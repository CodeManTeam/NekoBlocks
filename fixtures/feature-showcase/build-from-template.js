'use strict';
// Build an isolated demo from a user-supplied compatible Kitten4 work.
const fs=require('node:fs'),path=require('node:path');
const {applyAssetOperations,listAssets}=require('../../src/project/project-assets');
const {compileSource}=require('../../src/compiler/source-compiler');
const {compileJavaScriptProject}=require('../../src/compiler/javascript-project');

function build(template,images,sources){
 let p=structuredClone(template);
 const sceneSummary=listAssets(p).scenes.find(s=>s.actors.length);
 if(!sceneSummary)throw new Error('模板至少需要一个含角色的屏幕');
 const sceneId=sceneSummary.id,snakeId=sceneSummary.actors[0].id;
 // This is an explicitly isolated demo: remove all template scripts before
 // checking whether unused entities can be safely removed.
 for(const kind of ['actors','scenes'])for(const e of Object.values(p.theatre[kind]))e.block_data_json={blocks:{},connections:{},comments:{}};
 for(const id of Object.keys(p.theatre.actors))if(id!==snakeId)p=applyAssetOperations(p,[{type:'removeActor',entityId:id}]).project;
 for(const id of [...p.theatre.scenes_order])if(id!==sceneId)p=applyAssetOperations(p,[{type:'removeScene',entityId:id}]).project;
 const added=applyAssetOperations(p,[{type:'addActor',templateId:snakeId,sceneId,name:'星光果实'}]);p=added.project;const foodId=added.results[0].id;
 for(const [kind,id,image] of [['actors',snakeId,images.snake],['actors',foodId,images.food],['scenes',sceneId,images.background]]){
  const current=p.theatre[kind][id].current_style_id;
  p=applyAssetOperations(p,[{type:'replaceStyleImage',kind,entityId:id,styleId:current,dataUrl:image}]).project;
  for(const styleId of p.theatre[kind][id].styles.filter(x=>x!==current))p=applyAssetOperations(p,[{type:'removeStyle',kind,entityId:id,styleId}]).project;
 }
 p=applyAssetOperations(p,[{type:'pruneUnreferencedStyles'}]).project;
 p.theatre.actors[snakeId].name='小蛇';p.theatre.actors[foodId].name='星光果实';
 const definitions=[{id:'snake-demo-xs',name:'蛇身X',global:true,kind:'list',initial:[]},{id:'snake-demo-ys',name:'蛇身Y',global:true,kind:'list',initial:[]},{id:'snake-demo-score',name:'得分演示',global:true,initial:0},{id:'snake-demo-ended',name:'游戏结束',global:true,initial:0}];
 if(definitions.some(v=>p.variables?.[v.id]||Object.values(p.variables||{}).some(existing=>existing.name===v.name)))throw new Error('模板已包含示例变量名或 ID，请使用其他模板');
 p=compileSource(p,{version:1,variables:definitions,entities:[]},{scoped:true});
 for(const [id,y] of [['snake-demo-score',380],['snake-demo-ended',320]]){p.variables[id].position={x:-280,y};p.variables[id].visible=true;}
 return compileJavaScriptProject(p,[{kind:'actors',id:snakeId,source:sources.snake,label:'snake.js'},{kind:'actors',id:foodId,source:sources.food,label:'food.js'}]);
}
if(require.main===module){try{
 const [input,output]=process.argv.slice(2);if(!input||!output||process.argv.length!==4)throw new Error('用法: node fixtures/feature-showcase/build-from-template.js <用户模板.bcm4> <新作品.bcm4>');
 const image=file=>'data:image/png;base64,'+fs.readFileSync(path.join(__dirname,'assets',file)).toString('base64');
 const project=build(JSON.parse(fs.readFileSync(input,'utf8').replace(/^\uFEFF/,'')),{snake:image('snake.png'),food:image('food.png'),background:image('background.png')},{snake:fs.readFileSync(path.join(__dirname,'snake.js'),'utf8'),food:fs.readFileSync(path.join(__dirname,'food.js'),'utf8')});
 fs.writeFileSync(output,JSON.stringify(project),{flag:'wx'});console.log(`已生成 ${output}`);
}catch(error){console.error(error.message);process.exitCode=1;}}
module.exports={build};
