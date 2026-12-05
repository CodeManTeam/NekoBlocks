const fs=require('node:fs');
const p=JSON.parse(fs.readFileSync('output/interactive-cube-template.bcm4','utf8'));
const id='validation-local-list', actor='85f1720a-30f1-40f9-8b31-c27ce8814ad1';
p.variables[id]={id,name:'局部清单验证',is_global:false,current_entity:actor,type:'list',value:[],scale:1,visible:false,theme:'common',offset:{x:0,y:0},position:{x:-300,y:380}};
p.variable_order.push(id);
fs.writeFileSync('output/local-list-template.bcm4',JSON.stringify(p),{flag:'wx'});
