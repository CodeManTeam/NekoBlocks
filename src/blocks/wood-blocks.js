'use strict';
const reserved=['woodCall','woodValue'];
const specs={woodCall:'wood_block_set',woodValue:'wood_block_get'};
function validName(s){return typeof s==='string'&&s.length>0&&s!=='function';}
function parse(name,args,ctx){if(args.length<1||args.length>101||args[0]?.type!=='Literal'||!validName(args[0].value))ctx.fail(ctx.node,`${name} requires a function name and up to 100 arguments`);return {type:name,name:args[0].value,values:args.slice(1).map(a=>ctx.expression(a,ctx.scope))};}
function parseStatement(name,args,ctx){if(name!=='woodCall')return;return parse(name,args,ctx);}
function parseExpression(node,ctx){if(node.type!=='CallExpression'||node.callee.type!=='Identifier'||node.callee.name!=='woodValue')return;return parse('woodValue',node.arguments,{...ctx,node});}
function compile(node,ctx){if(!Object.hasOwn(specs,node.type))return;if(!validName(node.name)||!Array.isArray(node.values)||node.values.length>100)throw new Error('Invalid wood block');if(!ctx.project.toolbox||typeof ctx.project.toolbox!=='object'||Array.isArray(ctx.project.toolbox))throw new Error('Template toolbox metadata is required for wood blocks');ctx.project.toolbox.wood=true;const names=node.values.map((_,i)=>`VAR${i}`);const id=ctx.add(specs[node.type],{NAME:node.name},{mutation:`<mutation items="${names.length}"/>`,shadows:Object.fromEntries(names.map(n=>[n,ctx.numberShadow()]))});names.forEach((n,i)=>ctx.expression(node.values[i],id,n,ctx.scope));return id;}
function compileStatement(node,ctx){if(node.type!=='woodCall')return;return compile(node,ctx);}
function compileExpression(node,ctx){if(node.type!=='woodValue')return;return compile(node,ctx);}
function decompile(id,ctx,type){const b=ctx.block,m=/^<mutation items="(0|[1-9]\d*)"\s*(?:\/>|><\/mutation>)$/.exec(b.mutation||''),n=m?Number(m[1]):-1,names=Array.from({length:Math.max(0,Math.min(n,100))},(_,i)=>`VAR${i}`),children=ctx.children(id),inputs=children.filter(c=>c.type==='input');if(n<0||n>100||Object.keys(b.fields||{}).length!==1||!validName(b.fields.NAME)||b.is_output!==null||Object.keys(b.shadows||{}).some(x=>!names.includes(x))||inputs.length!==n||inputs.some(c=>c.input_type!=='value'||!names.includes(c.input_name))||(type==='woodValue'&&children.some(c=>c.type!=='input')))ctx.failBlock(id,'invalid wood block schema');return {type,name:b.fields.NAME,values:names.map(x=>ctx.expression(ctx.input(id,x,'value'),ctx.scope))};}
function decompileStatement(id,ctx){if(ctx.block.type!=='wood_block_set')return;return decompile(id,ctx,'woodCall');}
function decompileExpression(id,ctx){if(ctx.block.type!=='wood_block_get')return;return decompile(id,ctx,'woodValue');}
module.exports={reserved,parseStatement,parseExpression,compileStatement,compileExpression,decompileStatement,decompileExpression};
