'use strict';
const mobiles=['mobile_1','mobile_2'], directions=['up','down','left','right'];
const expressions={mobileSlope:['get_mobile_slope_value',['x','y','z']],mobileRocker:['get_mobile_rocker_value',['x','y']]};
const events={onMobileSlide:['mobileSlide','on_mobile_slide'],onMobileSlope:['mobileSlopeEvent','on_mobile_slope'],onMobileButton:['mobileButton','on_mobile_click_btn'],onMobileShake:['mobileShake','on_mobile_shake'],onDeviceShake:['deviceShake','on_shake'],onDeviceTilt:['deviceTilt','on_tilt']};
Object.setPrototypeOf(expressions,null); Object.setPrototypeOf(events,null);
const reserved=[...Object.keys(expressions),...Object.keys(events),'vibrateMobile','vibrateTimes','vibrateDuration'];
function parseExpression(node,ctx) {
  if(node.type!=='CallExpression'||node.callee.type!=='Identifier'||!expressions[node.callee.name])return;
  const [mobile,axis]=node.arguments, spec=expressions[node.callee.name];
  if(node.arguments.length!==2||mobile.type!=='Literal'||!mobiles.includes(mobile.value)||axis.type!=='Literal'||!spec[1].includes(axis.value))ctx.fail(node,'Invalid mobile and coordinate');
  return {type:node.callee.name,mobile:mobile.value,axis:axis.value};
}
function compileExpression(node,ctx) {
  const spec=expressions[node.type];if(!spec)return;
  if(!mobiles.includes(node.mobile)||!spec[1].includes(node.axis))throw new Error('Invalid mobile and coordinate');
  return ctx.add(spec[0],{mobile:node.mobile,coordinate:node.axis});
}
function decompileExpression(id,ctx) {
  const pair=Object.entries(expressions).find(([,v])=>v[0]===ctx.block.type);if(!pair)return;
  const b=ctx.block,f=b.fields||{};
  if(Object.keys(f).length!==2||!mobiles.includes(f.mobile)||!pair[1][1].includes(f.coordinate)||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).length||ctx.children(id).length)ctx.failBlock(id,'invalid mobile sensor');
  return {type:pair[0],mobile:f.mobile,axis:f.coordinate};
}
function parseStatement(name,args,ctx) {
  if(!['vibrateMobile','vibrateTimes','vibrateDuration'].includes(name))return;
  if(args.length!==1)ctx.fail(ctx.node,`${name} expects one argument`);
  if(name==='vibrateMobile'){if(args[0].type!=='Literal'||!mobiles.includes(args[0].value))ctx.fail(ctx.node,'Invalid mobile');return {type:name,mobile:args[0].value};}
  return {type:name,value:ctx.expression(args[0],ctx.scope)};
}
function compileStatement(node,ctx) {
  if(node.type==='vibrateMobile'){if(!mobiles.includes(node.mobile))throw new Error('Invalid mobile');return ctx.add('mobile_vibrate',{mobile:node.mobile});}
  if(!['vibrateTimes','vibrateDuration'].includes(node.type))return;
  const input=node.type==='vibrateTimes'?'times':'duration', id=ctx.add(node.type==='vibrateTimes'?'shock_for_n_times':'shock_duration',{}, {shadows:{[input]:ctx.numberShadow()}});
  ctx.expression(node.value,id,input,ctx.scope);return id;
}
function decompileStatement(id,ctx) {
  const b=ctx.block,fields=b.fields||{},kids=ctx.children(id).filter(c=>c.type==='input');
  if(b.type==='mobile_vibrate') {if(Object.keys(fields).length!==1||!mobiles.includes(fields.mobile)||kids.length||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).length)ctx.failBlock(id,'invalid mobile vibration');return {type:'vibrateMobile',mobile:fields.mobile};}
  if(!['shock_for_n_times','shock_duration'].includes(b.type))return;
  const input=b.type==='shock_for_n_times'?'times':'duration';
  if(Object.keys(fields).length||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).some(k=>k!==input)||kids.length!==1||kids[0].input_type!=='value'||kids[0].input_name!==input)ctx.failBlock(id,'invalid vibration input');
  return {type:b.type==='shock_for_n_times'?'vibrateTimes':'vibrateDuration',value:ctx.expression(ctx.input(id,input,'value'),ctx.scope)};
}
function eventFields(event,args) {
  if(event==='deviceShake')return args.length===0?{}:null;
  if(event==='deviceTilt')return args.length===1&&directions.includes(args[0])?{type:args[0]}:null;
  if(!mobiles.includes(args[0]))return null;
  if(event==='mobileShake')return args.length===1?{mobile:args[0]}:null;
  if(event==='mobileButton')return args.length===3&&['click','keydown','keyup'].includes(args[1])&&['A','B','X','Y'].includes(args[2])?{mobile:args[0],btn_event_type:args[1],type:args[2]}:null;
  return args.length===2&&directions.includes(args[1])?{mobile:args[0],type:args[1]}:null;
}
function parseEvent(item,ctx) {
  const call=item.expression, spec=item.type==='ExpressionStatement'&&call?.type==='CallExpression'&&call.callee.type==='Identifier'&&events[call.callee.name];if(!spec)return;
  const args=call.arguments, values=args.slice(0,-1);
  if(!args.length||values.some(a=>a.type!=='Literal')||!eventFields(spec[0],values.map(a=>a.value)))ctx.fail(item,`Invalid ${call.callee.name} arguments`);
  return {event:spec[0],args:values.map(a=>a.value),body:ctx.body(ctx.callback(args.at(-1)),new Set())};
}
function compileEvent(script,ctx) {
  const pair=Object.values(events).find(v=>v[0]===script.event);if(!pair)return;
  const fields=Array.isArray(script.args)&&eventFields(script.event,script.args);if(!fields)throw new Error('Invalid mobile event');
  return {id:ctx.add(pair[1],fields,{shadows:{DO:''}}),connection:{type:'input',input_type:'statement',input_name:'DO'}};
}
function decompileEvent(id,ctx) {
  const pair=Object.values(events).find(v=>v[1]===ctx.block.type);if(!pair)return;
  const b=ctx.block,f=b.fields||{},kids=ctx.children(id),event=pair[0];
  const args=event==='deviceShake'?[]:event==='deviceTilt'?[f.type]:event==='mobileShake'?[f.mobile]:event==='mobileButton'?[f.mobile,f.btn_event_type,f.type]:[f.mobile,f.type];
  const expected=eventFields(event,args);
  if(!expected||Object.keys(f).length!==Object.keys(expected).length||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).some(k=>k!=='DO')||kids.length>1||kids.some(c=>c.type!=='input'||c.input_type!=='statement'||c.input_name!=='DO'))ctx.failBlock(id,'invalid mobile event');
  return {event,args,body:kids.length?ctx.statementChain(kids[0].child):[]};
}
module.exports={reserved,parseExpression,compileExpression,decompileExpression,parseStatement,compileStatement,decompileStatement,parseEvent,compileEvent,decompileEvent};
