'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {exportProperties,describeProperties,applyProperties}=require('../project/project-properties');
try {
 const [command,templatePath,third,outputPath]=process.argv.slice(2);
 if(!['export','describe','apply'].includes(command)||!templatePath||!third||(command==='apply'?!outputPath:outputPath!==undefined))throw new Error('Usage: project-properties-cli.js export|describe <template.bcm4> <new-json> | apply <template.bcm4> <manifest.json> <new-project.bcm4>');
 const destination=command==='apply'?outputPath:third;
 const inputs=command==='apply'?[templatePath,third]:[templatePath];
 if(inputs.some(input=>path.resolve(input).toLowerCase()===path.resolve(destination).toLowerCase()))throw new Error('Output must differ from inputs');
 const template=JSON.parse(fs.readFileSync(templatePath,'utf8'));
 const result=command==='export'?exportProperties(template):command==='describe'?describeProperties(template):applyProperties(template,JSON.parse(fs.readFileSync(third,'utf8')));
 fs.writeFileSync(destination,JSON.stringify(result,null,command==='apply'?0:2)+'\n',{flag:'wx'});
 console.log(`Wrote ${destination}`);
} catch(error){console.error(error.message);process.exitCode=1;}
