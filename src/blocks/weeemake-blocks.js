'use strict';
// The options and input names are from the local hardware extension bundle.
const ports=['none','19','18','16','15'], motors=['1','2'], sides=['3','2','1'];
const notes='26 31 33 52 37 41 44 49 55 62 65 104 73 82 87 98 110 123 131 208 147 165 175 196 220 247 262 415 294 330 349 392 440 494 523 831 587 659 698 784 880 988 1047 1661 1175 1319 1397 1568 1760 1976 2093 3322 2349 2637 2794 3136 3520 3951 4186 6645 4699'.split(' ');
const buttons='69 70 71 68 67 13 64 25 7 9 21 22 12 24 94 8 28 90 66 82 74'.split(' ');
// Each entry: native type, fields, value inputs, statement flag, boolean flag.
const specs={
 weeLed:['led_light_on',[['pin',ports],['on',['on','off']]],[],true],
 weeCarLight:['car_light_on',[['pin',['4','3','13','14']],['on',['on','off']]],[],true],
 weeDisplay:['digital_show',[['pin',ports]],['value'],true],
 weeBuzzer:['buzzer_play_midi',[['hardware_midi',notes],['beats',['500','250','125','1000','2000']]],[],true],
 weeFan:['fan_speed',[['pin',ports]],['speed'],true],
 weeServo:['steering_angle',[['pin',ports]],['angle'],true],
 weeColor:['rgb_light_color',[['pin',ports],['flanking',sides],['color','color']],[],true],
 weeRgb:['rgb_light_color_digital',[['pin',ports],['flanking',sides]],['rgb_r','rgb_g','rgb_b'],true],
 weeMotor:['weeemake_motor_turn_speed',[['pin',motors]],['speed'],true],
 weeDistance:['get_distance',[['pin',ports]],[]],
 weeLight:['sensor_get_light_intensity',[],[]],
 weeSound:['sensor_get_sound_intensity',[],[]],
 weeTemperatureHumidity:['get_temp_humi',[['pin',ports],['sensor_type',['0','1']]],[]],
 weePotentiometer:['weeemake_get_potentiometer_angle',[['pin',ports]],[]],
 weeLine:['weeemake_get_double_line',[['pin',ports],['line_num',['1','2']]],[]],
 weeJoystickX:['weeemake_joystick_get_x_value',[['pin',ports]],[]],
 weeJoystickY:['weeemake_joystick_get_y_value',[['pin',ports]],[]],
 weeTouch:['is_touch_sensor_switch',[['pin',ports]],[],false,true],
 weeInfrared:['is_infrared_control',[['button',buttons]],[],false,true],
 weeMotion:['weeemake_is_get_sport',[['pin',ports]],[],false,true]
};
Object.setPrototypeOf(specs,null);
const reserved=Object.keys(specs), booleanTypes=reserved.filter(k=>specs[k][4]);
const byBlock=Object.fromEntries(Object.entries(specs).map(([k,v])=>[v[0],k]));
Object.setPrototypeOf(byBlock,null);
const valid=(rule,value)=>rule==='color'?typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value):rule.includes(value);
function parse(name,args,ctx,node){const [,fields,inputs]=specs[name];if(args.length!==fields.length+inputs.length||fields.some(([,rule],i)=>args[i]?.type!=='Literal'||!valid(rule,args[i].value)))ctx.fail(node,`Invalid ${name} arguments`);return {type:name,fields:Object.fromEntries(fields.map(([field],i)=>[field,args[i].value])),values:inputs.map((_,i)=>ctx.expression(args[fields.length+i],ctx.scope))};}
function parseExpression(node,ctx){if(node.type!=='CallExpression'||node.callee.type!=='Identifier'||!Object.hasOwn(specs,node.callee.name)||specs[node.callee.name][3])return;return parse(node.callee.name,node.arguments,ctx,node);}
function parseStatement(name,args,ctx){if(!specs[name]?.[3])return;return parse(name,args,ctx,ctx.node);}
function compile(node,ctx){const spec=specs[node.type];if(!spec)return;const [block,fields,inputs]=spec;if(!node.fields||!Array.isArray(node.values)||node.values.length!==inputs.length||Object.keys(node.fields).length!==fields.length||fields.some(([f,v])=>!valid(v,node.fields[f])))throw new Error(`Invalid ${node.type} arguments`);const nativeFields=node.type==='weeBuzzer'?{...node.fields,hardware_midi:Number(node.fields.hardware_midi)}:node.fields;const id=ctx.add(block,nativeFields,{shadows:Object.fromEntries(inputs.map(input=>[input,ctx.numberShadow()]))});inputs.forEach((input,i)=>ctx.expression(node.values[i],id,input,ctx.scope));return id;}
function compileExpression(node,ctx){if(specs[node.type]&&!specs[node.type][3])return compile(node,ctx);}
function compileStatement(node,ctx){if(specs[node.type]?.[3])return compile(node,ctx);}
function decompile(id,ctx,statement){const name=byBlock[ctx.block.type],spec=specs[name];if(!spec||!!spec[3]!==statement)return;const [,fields,inputs]=spec,b=ctx.block,f={...(b.fields||{})},children=ctx.children(id),kids=children.filter(c=>c.type==='input');if(name==='weeBuzzer'&&typeof f.hardware_midi==='number')f.hardware_midi=String(f.hardware_midi);if(Object.keys(f).length!==fields.length||fields.some(([key,rule])=>!valid(rule,f[key]))||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).some(k=>!inputs.includes(k))||kids.length!==inputs.length||kids.some(c=>c.input_type!=='value'||!inputs.includes(c.input_name))||new Set(kids.map(c=>c.input_name)).size!==inputs.length||(!statement&&children.some(c=>c.type!=='input')))ctx.failBlock(id,'invalid WeeeMake block schema');return {type:name,fields:f,values:inputs.map(key=>ctx.expression(ctx.input(id,key,'value'),ctx.scope))};}
function decompileExpression(id,ctx){return decompile(id,ctx,false);}
function decompileStatement(id,ctx){return decompile(id,ctx,true);}
module.exports={reserved,booleanTypes,parseExpression,parseStatement,compileExpression,compileStatement,decompileExpression,decompileStatement,specs};
