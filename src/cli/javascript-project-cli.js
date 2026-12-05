const fs = require('node:fs');
const path = require('node:path');
const { compileJavaScriptProject } = require('../compiler/javascript-project');
const { uploadEmbeddedImages } = require('../publish/cdn-upload');
const { readSession } = require('../publish/cdn-session');
const { checkOutput, writeProject } = require('../publish/cdn-publish-file');

(async () => {
 let uploading=false;
 try {
  const args=process.argv.slice(2),upload=args[0]==='--upload-images';if(upload)args.shift();
  const [templatePath,manifestPath,outputPath]=args;
  if(args.length!==3||!templatePath||!manifestPath||!outputPath)throw new Error('Usage: node src/cli/javascript-project-cli.js [--upload-images] <template.bcm4> <project.json> <new-output.bcm4>');
  if([templatePath,manifestPath].some(input=>path.resolve(input).toLowerCase()===path.resolve(outputPath).toLowerCase()))throw new Error('Output must differ from inputs');
  checkOutput(outputPath);
  const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
  if(manifest.version!==1||!Array.isArray(manifest.entities))throw new Error('Project manifest requires version 1 and entities');
  const base=path.dirname(path.resolve(manifestPath));
  const entries=manifest.entities.map(entry=>{
   if(!entry||typeof entry.file!=='string'||!entry.file)throw new Error('Each entity requires a source file');
   const sourcePath=path.resolve(base,entry.file);
   if(sourcePath.toLowerCase()===path.resolve(outputPath).toLowerCase())throw new Error('Output must differ from source files');
   return {kind:entry.kind,id:entry.id,source:fs.readFileSync(sourcePath,'utf8'),label:entry.file};
  });
  const template=JSON.parse(fs.readFileSync(templatePath,'utf8'));let result=compileJavaScriptProject(template,entries);
  if(upload){uploading=true;const session=await readSession();result=(await uploadEmbeddedImages(result,session)).project;}
  writeProject(outputPath,result);
  console.log(`Compiled ${entries.length} entities to ${outputPath}`);
 } catch(error) {
  const uploadErrors=['Invalid session input','Invalid project styles','Unsupported embedded image format','Invalid or oversized embedded image','CDN authorization request failed','Invalid CDN authorization response','Invalid CDN response','CDN image upload failed','Cannot create output'];
  console.error(uploading&&!uploadErrors.includes(error?.message)?'Unable to upload images':error.message);process.exitCode=1;
 }
})();
