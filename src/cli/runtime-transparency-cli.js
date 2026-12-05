'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {setRuntimeTransparency,inspectRuntimeTransparency}=require('../project/runtime-transparency');
try{
 const [command,input,kind,id,value,output,...extra]=process.argv.slice(2);
 if(extra.length||!input||!kind||!id||!['get','set'].includes(command)||command==='get'&&(value!==undefined||output!==undefined)||command==='set'&&(!output||!/^([0-9]+|remove)$/.test(value||'')))throw new Error('Usage: runtime-transparency-cli.js get <project> <actors|scenes> <id> | set <project> <actors|scenes> <id> <0-100|remove> <new-project>');
 const project=JSON.parse(fs.readFileSync(input,'utf8'));
 if(command==='get')console.log(JSON.stringify({runtimeTransparency:inspectRuntimeTransparency(project,kind,id)}));
 else{if(path.resolve(input).toLowerCase()===path.resolve(output).toLowerCase())throw new Error('Output must differ from input');const result=setRuntimeTransparency(project,kind,id,value==='remove'?null:Number(value));fs.writeFileSync(output,JSON.stringify(result)+'\n',{flag:'wx'});console.log(`Wrote ${output}`);}
}catch(error){console.error(error.message);process.exitCode=1;}
