'use strict';
// Schemas taken from the local Kitten 4 hardware extension bundle.
const specs = {
  microbitDisplayText: ['microbit_display_text', [], ['content']],
  microbitSetBrightness: ['microbit_set_light_intensity', [], ['intensity']],
  microbitSetPixel: ['microbit_set_xy_light_intensity', [], ['x','y','intensity']],
  microbitTurnOffPixel: ['microbit_turn_off_xy_light', [], ['x','y']],
  microbitClear: ['microbit_clear_screen', [], []],
  microbitButton: ['microbit_is_press_key', [['action',['down','up']],['key',['A','B']]], [], true],
  microbitInclined: ['microbit_is_incline', [['incline',['LEFT','RIGHT']]], [], true],
  microbitInclineAngle: ['microbit_get_incline_angle', [['incline',['LEFT','RIGHT']]], []],
  microbitAcceleration: ['microbit_get_acceleration', [['acceleration',['i','x','y','z']]], []],
  microbitLight: ['microbit_get_light_intensity', [], []],
  microbitTemperature: ['microbit_get_temperature', [], []],
  microbitCompassHeading: ['microbit_get_compass_heading', [], []],
  microbitCompassField: ['microbit_get_compass_field_strength', [['field_strength',['i','x','y','z']]], []],
  microbitPinLevel: ['microbit_is_pin_level', [['pin',['0','1','2']],['level',['false','true']]], [], true],
};
const events = {
 onMicrobitButton: ['microbit_when_press_key',[['action',['down','up']],['key',['A','B']]]],
 onMicrobitIncline: ['microbit_when_incline',[['incline',['LEFT','RIGHT']]]],
 onMicrobitGesture: ['microbit_when_be_operated',[['operation',['SHAKE','LOGOUP','LOGODOWN','SCREENUP','SCREENDOWN','FREEFALL','THREEG','SIXG','EIGHTG']]]],
};
const lattice = { microbitDisplayImage: ['microbit_display_lattice_image', 'preset_lattice'], microbitDisplayCustomImage: ['microbit_display_custom_lattice_image', 'custom_lattice'] };
const statements = new Set([...Object.keys(specs).slice(0,5), ...Object.keys(lattice)]);
const reserved = [...Object.keys(specs), ...Object.keys(lattice), ...Object.keys(events)];
const booleanTypes = Object.keys(specs).filter(k => specs[k][3]);
const byBlock = Object.fromEntries(Object.entries(specs).map(([k,v])=>[v[0],k]));
const eventByBlock = Object.fromEntries(Object.entries(events).map(([k,v])=>[v[0],k]));
function parseArgs(name,args,ctx) {
 const [,fields,inputs]=specs[name];
 if(args.length!==fields.length+inputs.length || fields.some((f,i)=>args[i]?.type!=='Literal'||!f[1].includes(args[i].value))) ctx.fail(ctx.node, `Invalid ${name} arguments`);
 return {type:name, fields:Object.fromEntries(fields.map(([f],i)=>[f,args[i].value])), values:inputs.map((_,i)=>ctx.expression(args[fields.length+i],ctx.scope))};
}
function parseExpression(node,ctx){if(node.type!=='CallExpression'||node.callee.type!=='Identifier'||!Object.hasOwn(specs,node.callee.name)||statements.has(node.callee.name))return;return parseArgs(node.callee.name,node.arguments,{...ctx,node});}
function validLattice(value, preset) { try { const v=JSON.parse(value); return v && typeof v.title==='string' && (preset ? Number.isInteger(v.index) && v.index>=0 && v.index<=39 : v.index==='') && Array.isArray(v.value) && v.value.length===25 && v.value.every(x=>x===0||x===1) && Object.keys(v).sort().join(',')==='index,title,value'; } catch { return false; } }
function parseStatement(name,args,ctx){if(!statements.has(name))return;if(lattice[name]){if(args.length!==1 || args[0].type!=='Literal' || typeof args[0].value!=='string' || !validLattice(args[0].value,name==='microbitDisplayImage'))ctx.fail(ctx.node,'Invalid micro:bit lattice JSON'); return {type:name,lattice:args[0].value};} return parseArgs(name,args,ctx);}
function compile(node,ctx){if(!Object.hasOwn(specs,node.type))return;const spec=specs[node.type];const [block,fields,inputs]=spec;if(!node.fields||!Array.isArray(node.values)||node.values.length!==inputs.length||Object.keys(node.fields).length!==fields.length||fields.some(([f,v])=>!v.includes(node.fields[f])))throw new Error(`Invalid ${node.type} arguments`);const id=ctx.add(block,node.fields,{shadows:Object.fromEntries(inputs.map(x=>[x,ctx.numberShadow(x==='content'?'text':'plain')]))});inputs.forEach((x,i)=>ctx.expression(node.values[i],id,x,ctx.scope));return id;}
function compileExpression(node,ctx){if(statements.has(node.type))return;return compile(node,ctx);}
function compileStatement(node,ctx){if(!statements.has(node.type))return;if(lattice[node.type]){if(!validLattice(node.lattice,node.type==='microbitDisplayImage'))throw new Error('Invalid micro:bit lattice JSON');return ctx.add(lattice[node.type][0],{[lattice[node.type][1]]:node.lattice});}return compile(node,ctx);}
function decompile(id,ctx){if(!Object.hasOwn(byBlock,ctx.block.type))return;const name=byBlock[ctx.block.type];const [,fields,inputs]=specs[name], b=ctx.block, actual=b.fields||{}, children=ctx.children(id), incoming=children.filter(c=>c.type==='input');if(Object.keys(actual).length!==fields.length||fields.some(([f,v])=>!v.includes(actual[f]))||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).some(x=>!inputs.includes(x))||incoming.length!==inputs.length||incoming.some(c=>c.input_type!=='value'||!inputs.includes(c.input_name))||(!statements.has(name)&&children.some(c=>c.type!=='input')))ctx.failBlock(id,'invalid micro:bit block schema');return {type:name,fields:actual,values:inputs.map(x=>ctx.expression(ctx.input(id,x,'value'),ctx.scope))};}
function decompileExpression(id,ctx){if(statements.has(byBlock[ctx.block.type]))return;return decompile(id,ctx);}
function decompileStatement(id,ctx){const entry=Object.entries(lattice).find(([,s])=>s[0]===ctx.block.type);if(entry){const [type,[,field]]=entry,b=ctx.block,value=b.fields?.[field];if(Object.keys(b.fields||{}).length!==1||!validLattice(value,type==='microbitDisplayImage')||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).length||ctx.children(id).some(x=>x.type==='input'))ctx.failBlock(id,'invalid micro:bit lattice schema');return {type,lattice:value};}if(!statements.has(byBlock[ctx.block.type]))return;return decompile(id,ctx);}
function parseEvent(item,ctx){const call=item.expression,name=call?.callee?.name;if(item.type!=='ExpressionStatement'||call?.type!=='CallExpression'||call.callee.type!=='Identifier'||!Object.hasOwn(events,name))return;const fields=events[name][1],args=call.arguments;if(call.optional||args.length!==fields.length+1||fields.some((f,i)=>args[i]?.type!=='Literal'||!f[1].includes(args[i].value)))ctx.fail(item,`Invalid ${name} arguments`);return {event:name,fields:Object.fromEntries(fields.map(([f],i)=>[f,args[i].value])),body:ctx.body(ctx.callback(args.at(-1)),new Set())};}
function compileEvent(script,ctx){if(!Object.hasOwn(events,script.event))return;const spec=events[script.event];const [block,fields]=spec;if(!script.fields||Object.keys(script.fields).length!==fields.length||fields.some(([f,v])=>!v.includes(script.fields[f])))throw new Error('Invalid micro:bit event');const id=ctx.add(block,script.fields,{shadows:{DO:''}});return {id,connection:{type:'input',input_type:'statement',input_name:'DO'}};}
function decompileEvent(id,ctx){if(!Object.hasOwn(eventByBlock,ctx.block.type))return;const name=eventByBlock[ctx.block.type];const b=ctx.block,fields=events[name][1],actual=b.fields||{},out=ctx.children(id);if(Object.keys(actual).length!==fields.length||fields.some(([f,v])=>!v.includes(actual[f]))||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).some(x=>x!=='DO')||out.length>1||out.some(x=>x.type!=='input'||x.input_type!=='statement'||x.input_name!=='DO'))ctx.failBlock(id,'invalid micro:bit event schema');return {event:name,fields:actual,body:out.length?ctx.statementChain(out[0].child):[]};}
module.exports={reserved,booleanTypes,parseExpression,parseStatement,compileExpression,compileStatement,decompileExpression,decompileStatement,parseEvent,compileEvent,decompileEvent};
