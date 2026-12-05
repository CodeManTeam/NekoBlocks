'use strict';
// Run from the repository before packaging to refresh the shipped API catalog.
const fs=require('node:fs');
const path=require('node:path');
const {extensions}=require('../src/blocks/block-extensions');
const core=['onStart','onClick','onMessage','onBackdropChange','onCloneStart','cloneActor','broadcastAndWait','switchScreen','keyPressed','keyReleased','touchingMouse','collides','touchingColor','mouseDown','mouseClick','mouseUp','currentTime','mouseX','mouseY','captureFace','faceAge','faceEmotion','faceShape','cameraOn','cameraOff','cameraOpacity','cameraMotion','repeat','repeatTimes','forever','warp','stop','selfAttribute','actorAttribute','getVar','setVar','changeVar','listLength','listItem','listFirstValue','listLast','deleteListLast','appendList','insertList','clearList','deleteListItem','deleteListFirst','equals','modulo','random','sin','cos','tan','asin','acos','atan','joinText','answer','username','cloudValue','cloudListLength','setCloud','appendCloudList','prependCloudList','deleteCloudList','deleteCloudLast','clearCloudList','showCloudList','hideCloudList','setEffect','setFillColor','showVar','hideVar','ask','setCostume','nextCostume','previousCostume','setLayer','penUp','penDown','clearDrawing','appear','disappear','wait','pointTowards','goForward','moveSteps','rotate','turn','changeX','changeY','setScale','setPenSize','setPenColor','moveTo','showRanking','hideRanking'];
const names=new Set(core);
for(const e of extensions) for(const name of e.reserved||[]) if(/^[A-Za-z_$][\w$]*$/.test(name)) names.add(name);
for(const name of Object.keys(require('../src/shared/face-predicates').FACE_PREDICATES)) names.add(name);
const catalog=[...names].sort();
fs.writeFileSync(path.join(__dirname,'api-catalog.json'),JSON.stringify(catalog,null,2)+'\n');
const signatures={};
for(const extension of extensions) for(const [name,spec] of Object.entries(extension.specs||{})) {
  if(!names.has(name)||!spec||Array.isArray(spec)||!Array.isArray(spec.inputs))continue;
  const fields=Array.isArray(spec.fields)?spec.fields:[];
  const params=[...fields,...spec.inputs].map(item=>Array.isArray(item)?item[0]:undefined);
  if(params.every(param=>typeof param==='string'))signatures[name]=params;
}
for(const [name,spec] of Object.entries(require('../src/blocks/physics-specs.json')))if(names.has(name))signatures[name]=spec[2].map(([,key])=>key);
fs.writeFileSync(path.join(__dirname,'api-signatures.json'),JSON.stringify(signatures,null,2)+'\n');
const alternatives=catalog.map(name=>name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|');
const grammar={name:'Kitten4 JavaScript',scopeName:'source.kitten4',patterns:[{name:'support.function.kitten4',match:`\\b(?:${alternatives})\\b(?=\\s*\\()`},{include:'source.js'}]};
fs.writeFileSync(path.join(__dirname,'syntaxes','kitten4.tmLanguage.json'),JSON.stringify(grammar,null,2)+'\n');
