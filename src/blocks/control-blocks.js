'use strict';
const specs = { waitUntil:'wait_until', repeatUntil:'repeat_forever_until' };
const reserved = [...Object.keys(specs),'onCondition','onGroupActivated'];
function parseEvent(item,ctx) {
 const call=item.expression;if(item.type!=='ExpressionStatement'||call?.type!=='CallExpression'||call.callee.type!=='Identifier'||!['onCondition','onGroupActivated'].includes(call.callee.name))return;
 if(call.callee.name==='onGroupActivated'){if(call.arguments.length!==1)ctx.fail(item,'onGroupActivated requires a callback');return {event:'groupActivated',body:ctx.body(ctx.callback(call.arguments[0]),new Set())};}
 if(call.arguments.length!==2)ctx.fail(item,'onCondition requires a condition and callback');const scope=new Set();return {event:'condition',test:ctx.conditionExpression(call.arguments[0],scope),body:ctx.body(ctx.callback(call.arguments[1]),scope)};
}
function compileEvent(script,ctx) {
 if(script.event==='groupActivated')return {id:ctx.add('on_running_group_activated'),connection:{type:'next'}};
 if(script.event!=='condition')return;
 const id=ctx.add('when',{}, {shadows:{condition:'<empty type="logic_empty"/>',DO:''}});ctx.expression(script.test,id,'condition');return {id,connection:{type:'input',input_type:'statement',input_name:'DO'}};
}
function decompileEvent(id,ctx) {
 const b=ctx.block;if(b.type==='on_running_group_activated'){const children=ctx.children(id);if(Object.keys(b.fields||{}).length||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).length||children.length>1||children.some(c=>c.type!=='next'))ctx.failBlock(id,'invalid group activation event');return {event:'groupActivated',body:children.length?ctx.statementChain(children[0].child):[]};}if(b.type!=='when')return;const children=ctx.children(id);
 if(Object.keys(b.fields||{}).length||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).some(k=>!['condition','DO'].includes(k))||children.filter(c=>c.type==='input'&&c.input_type==='value'&&c.input_name==='condition').length!==1||children.filter(c=>c.type==='input'&&c.input_type==='statement'&&c.input_name==='DO').length>1||children.some(c=>c.type!=='input'||!(c.input_name==='condition'&&c.input_type==='value'||c.input_name==='DO'&&c.input_type==='statement'))||children.length>2)ctx.failBlock(id,'invalid condition event schema');
 const body=children.find(c=>c.input_name==='DO');return {event:'condition',test:ctx.expression(ctx.input(id,'condition','value')),body:body?ctx.statementChain(body.child):[]};
}
function parseStatement(name,args,ctx) {
  if (!Object.hasOwn(specs,name)) return;
  if(args.length!==(name==='waitUntil'?1:2)) ctx.fail(ctx.node,`${name} requires a condition${name==='repeatUntil'?' and callback':''}`);
  const test = ctx.conditionExpression(args[0],ctx.scope);
  return name==='waitUntil'?{type:name,test}:{type:name,test,body:ctx.body(ctx.callback(args[1]),ctx.scope)};
}
function compileStatement(node,ctx) {
  if (!Object.hasOwn(specs,node.type)) return;
  const loop=node.type==='repeatUntil',id=ctx.add(specs[node.type],{}, {shadows:{condition:'<empty type="logic_empty"/>',...(loop?{DO:''}:{})}});
  ctx.expression(node.test,id,'condition',ctx.scope);
  if(loop)ctx.chainInto(node.body,id,{type:'input',input_type:'statement',input_name:'DO'},ctx.scope);
  return id;
}
function decompileStatement(id,ctx) {
  const type=Object.keys(specs).find(k=>specs[k]===ctx.block.type);if(!type)return;
  const loop=type==='repeatUntil', allowed=loop?['condition','DO']:['condition'];
  const children=ctx.children(id).filter(c=>c.type==='input');
  if(Object.keys(ctx.block.fields||{}).length||(ctx.block.mutation||'')!==''||ctx.block.is_output!==null||Object.keys(ctx.block.shadows||{}).some(k=>!allowed.includes(k))||children.some(c=>!(c.input_name==='condition'&&c.input_type==='value'||loop&&c.input_name==='DO'&&c.input_type==='statement'))||children.filter(c=>c.input_name==='condition'&&c.input_type==='value').length!==1||children.filter(c=>c.input_name==='DO'&&c.input_type==='statement').length>(loop?1:0)||children.length>(loop?2:1))ctx.failBlock(id,`invalid ${ctx.block.type} schema`);
  const test=ctx.expression(ctx.input(id,'condition','value'),ctx.scope);
  const child=children.find(c=>c.input_name==='DO');
  return loop?{type,test,body:child?ctx.statementChain(child.child,ctx.scope):[]}:{type,test};
}
module.exports={reserved,parseStatement,compileStatement,decompileStatement,parseEvent,compileEvent,decompileEvent};
