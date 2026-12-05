const fs=require('node:fs');const {compileSource}=require('../src/compiler/source-compiler');
const p=JSON.parse(fs.readFileSync('output/interactive-cube-template.bcm4','utf8'));
const variables=[{id:'validation-list-a',name:'清单甲',kind:'list',global:true,initial:[]},{id:'validation-list-b',name:'清单乙',kind:'list',global:true,initial:[]}, ...['查找位置','包含结果','替换结果','复制结果'].map((name,i)=>({id:'data-check-'+i,name,global:true,initial:0}))];
const result=compileSource(p,{version:1,variables,entities:[]},{scoped:true});
for(let i=0;i<4;i++){const v=result.variables['data-check-'+i];v.visible=true;v.position={x:-280,y:380-i*55};}
fs.writeFileSync('output/data-runtime-template.bcm4',JSON.stringify(result),{flag:'wx'});

