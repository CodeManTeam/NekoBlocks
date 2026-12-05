'use strict';
const {randomUUID}=require('node:crypto');
const languages=['english','chinese','classical_chinese','french','spanish','japanese'];
const speechLanguages=['zh-hans','en'];
const specs={translateText:{block:'translate',field:'language',values:languages,input:'text',statement:true},translatedText:{block:'translate_result',field:'language',values:languages,input:'text'},recognizeVoice:{block:'voice_recognition',field:'lang',values:speechLanguages,statement:true},askVoice:{block:'self_ask_listen',field:'lang',values:speechLanguages,input:'text',statement:true},voiceAnswer:{block:'get_voice_answer'}};
Object.setPrototypeOf(specs,null);
const reserved=Object.keys(specs);
function parse(name,args,ctx,node) {
 const spec=specs[name];if(!spec)return;
 const count=(spec.field?1:0)+(spec.input?1:0);if(args.length!==count)ctx.fail(node,`${name} expects ${count} arguments`);
 const result={type:name};
 if(spec.field){if(args[0].type!=='Literal'||!spec.values.includes(args[0].value))ctx.fail(args[0],`Invalid ${name} language`);result.language=args[0].value;}
 if(spec.input)result.text=ctx.expression(args[spec.field?1:0],ctx.scope);
 return result;
}
function compile(node,ctx) {
 const spec=specs[node.type];if(!spec)return;
 if(spec.field&&!spec.values.includes(node.language))throw new Error(`Invalid ${node.type} language`);
 if(spec.input&&(!node.text||typeof node.text!=='object'))throw new Error(`${node.type} requires text`);
 const fields=spec.field?{[spec.field]:node.language}:{};
 const shadows=spec.input?{[spec.input]:`<shadow type="text" id="${randomUUID()}"><field name="TEXT"/></shadow>`}:{};
 const id=ctx.add(spec.block,fields,{shadows});if(spec.input)ctx.expression(node.text,id,spec.input,ctx.scope);return id;
}
function decompile(id,ctx,statement) {
 const pair=Object.entries(specs).find(([,s])=>s.block===ctx.block.type&&!!s.statement===statement);if(!pair)return;
 const [type,spec]=pair,b=ctx.block,fields=b.fields||{},kids=ctx.children(id).filter(c=>c.type==='input');
 if(Object.keys(fields).length!==(spec.field?1:0)||(spec.field&&!spec.values.includes(fields[spec.field]))||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).some(k=>k!==spec.input)||kids.length!==(spec.input?1:0)||kids.some(c=>c.input_type!=='value'||c.input_name!==spec.input))ctx.failBlock(id,`invalid ${b.type} schema`);
 return {type,...(spec.field?{language:fields[spec.field]}:{}),...(spec.input?{text:ctx.expression(ctx.input(id,spec.input,'value'),ctx.scope)}:{})};
}
function parseExpression(node,ctx){if(node.type!=='CallExpression'||node.callee.type!=='Identifier'||!specs[node.callee.name]||specs[node.callee.name].statement)return;return parse(node.callee.name,node.arguments,ctx,node);}
function parseStatement(name,args,ctx){if(!specs[name]?.statement)return;return parse(name,args,ctx,ctx.node);}
function compileExpression(node,ctx){if(specs[node.type]&&!specs[node.type].statement)return compile(node,ctx);}
function compileStatement(node,ctx){if(specs[node.type]?.statement)return compile(node,ctx);}
function decompileExpression(id,ctx){return decompile(id,ctx,false);}
function decompileStatement(id,ctx){return decompile(id,ctx,true);}
module.exports={reserved,parseExpression,parseStatement,compileExpression,compileStatement,decompileExpression,decompileStatement};
