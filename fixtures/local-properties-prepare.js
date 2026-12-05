const fs=require('node:fs');
const p=JSON.parse(fs.readFileSync('output/local-list-template.bcm4','utf8'));
const id='validation-local-variable', actor='85f1720a-30f1-40f9-8b31-c27ce8814ad1';
p.variables[id]={id,name:'局部计分',is_global:false,current_entity:actor,type:'any',value:0,scale:1,visible:false,theme:'common',offset:{x:0,y:0},position:{x:-280,y:380}};
p.variable_order.push(id);
fs.writeFileSync('output/local-properties-template.bcm4',JSON.stringify(p),{flag:'wx'});
