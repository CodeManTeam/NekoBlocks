'use strict';
const {validActorTarget,validActorAttribute}=require('../shared/sensing-targets');
const specs = {
  clearEffects: {block:'self_clear_effects'},
  stampImage: {block:'image_stamp'},
  stampText: {block:'stamp', fields:[['alignment','align',['center','right','left']]], inputs:[['text','text','text'],['size','size']]},
  beginPenPath: {block:'pen_begin_path'},
  closePenPath: {block:'pen_close_path'},
  setPenPath: {block:'set_pen_path', fields:[['point','point',['start_point','end_point']]]},
  setPenLayer: {block:'set_layer_with_pen', fields:[['position','position',['below','above']]]},
  changePenSize: {block:'self_change_pen_size_2', fields:[['direction','increase',['increase','decrease']]], inputs:[['value','steps']]},
  changeLegacyPenShade: {block:'self_change_pen_shade',inputs:[['value','steps']]},
  changeLegacyPenSize: {block:'self_change_pen_size',inputs:[['value','steps']]},
  changeLegacyPenProperty: {block:'self_change_pen_color_property',fields:[['property','scope',['hue','saturation','brightness','alpha']]],inputs:[['value','steps']]},
  setPenProperty: {block:'self_set_pen_color_property', fields:[['property','scope',['hue','saturation','brightness','alpha']]], inputs:[['value','val']]},
  changePenProperty: {block:'self_change_pen_color_property_2', fields:[['property','scope',['hue','saturation','brightness','alpha']],['direction','increase',['increase','decrease']]], inputs:[['value','steps']]},
  flip: {block:'self_flip', fields:[['axis','options',['0','1']]]},
  setRotationType: {block:'self_set_rotation_type', fields:[['mode','rotation_type',['0','1','2']]]},
  shake: {block:'self_shake', inputs:[['time','time']]},
  setCoordinate: {block:'self_set_position', fields:[['axis','coordinary',['x','y']]], inputs:[['value','value']]},
  glideTo: {block:'self_glide_to', inputs:[['x','x'],['y','y'],['time','time']]},
  glideCoordinate: {block:'self_glide_coordinate', fields:[['axis','coordinary',['x','y']],['direction','increase',['increase','decrease']]], inputs:[['time','time'],['value','value']]},
  setDraggable: {block:'self_set_draggable', fields:[['enabled','draggable',['0','1']]]},
  fadeVisibility: {block:'self_gradually_show_hide', fields:[['mode','is_show',['hide','show']]], inputs:[['time','time']]},
  changeScale: {block:'self_change_scale_2', fields:[['direction','increase',['increase','decrease']]], inputs:[['value','scale']]},
  setDimension: {block:'set_width_height_scale', fields:[['dimension','type',['width','height']]], inputs:[['value','value']]},
  changeDimension: {block:'add_width_height_scale_2', fields:[['dimension','type',['width','height']],['direction','increase',['increase','decrease']]], inputs:[['value','value']]},
  changeLegacyScale: {block:'self_change_scale', inputs:[['value','scale']]},
  changeLegacySize: {block:'self_change_size', fields:[['dimension','type',['scale','width','height']]], inputs:[['value','scale']]},
  changeLegacyDimension: {block:'add_width_height_scale', fields:[['dimension','type',['width','height']]], inputs:[['value','value']]},
  changeEffect: {block:'self_change_effect_3', fields:[['effect','scope',['0','1','2','3','4','5','6','7']],['direction','increase',['increase','decrease']]], inputs:[['value','steps']]},
  setLegacyEffect: {block:'self_set_effect', fields:[['effect','scope',['0','1','2','3','4','5','6','7']]], inputs:[['value','val']]},
  changeLegacyEffect: {block:'self_change_effect', fields:[['effect','scope',['0','1','2','3','4','5','6','7']]], inputs:[['value','steps']]},
  changeLegacyEffect2: {block:'self_change_effect_2', fields:[['effect','scope',['0','1','2','3','4','5','6','7']]], inputs:[['value','steps']]},
  bringToTop: {block:'set_top'},
  changeLegacyLayer: {block:'self_change_layer', inputs:[['value','n']]},
  setLegacyCostumeIndex: {block:'set_costume_by_index',inputs:[['index','index']]},
  nextLegacyCostume: {block:'self_next_style'},
  legacyFadeIn: {block:'self_gradually_appear',inputs:[['time','time']]},
  legacyFadeOut: {block:'self_gradually_disappear',inputs:[['time','time']]},
  sayFor: {block:'self_dialog',fields:[['mode','type',['say','think']]],inputs:[['text','text','text'],['time','time']]},
  sayUntilFinished: {block:'self_dialog_wait',fields:[['mode','type',['say','think']]],inputs:[['text','text','text']]},
  showLegacyStageDialog: {block:'show_stage_dialog',inputs:[['text','text','text']]},
  changeLegacyCoordinate: {block:'self_change_position',fields:[['axis','coordinary',['x','y']]],inputs:[['value','value']]},
  glideLegacyCoordinate: {block:'self_glide_position',fields:[['axis','coordinary',['x','y']]],inputs:[['time','time'],['value','value']]},
  switchLegacySceneIndex: {block:'set_scene_by_index',inputs:[['index','index']]},
  resetLegacyTimer: {block:'reset_timer'},
  breakLoop: {block:'break'},
  bounceAtEdge: {block:'self_bounce_off_edge'},
  terminateProject: {block:'terminate', terminal:true},
  restartProject: {block:'restart', terminal:true},
  disposeClone: {block:'dispose_clone'},
  disposeLegacyClone: {block:'dispose'}
};
const byBlock = new Map(Object.entries(specs).map(([name,spec])=>[spec.block,[name,spec]]));
const reserved = [...Object.keys(specs), 'onKey', 'onSwipe', 'onSelfMouse', 'broadcast', 'messageRef', 'faceTarget', 'moveToTarget', 'stageDialog', 'setActorVisibility','cloneIndex','cloneCount','cloneProperty','cloneAt','syncTell','tellActor','setLegacyCostume','choice','legacyChoice','legacyChoiceIndex','rotateAround','askAndChoose','legacyScreenIs','legacyActorAttribute','legacyActorAttribute2','decreaseCoordinate'];
const booleanTypes=['legacyScreenIs'];
const forbiddenInWarp=['syncTell','tell'];
const terminalTypes = Object.keys(specs).filter(name=>specs[name].terminal);
function validTarget(name,target,project,kind,id) {
  if (kind !== 'actors') return false;
  if (target === '__random' || target === (name === 'faceTarget' ? '__mouse' : '__pointer')) return true;
  return typeof target === 'string' && target !== id && !!project.theatre.actors?.[target] && project.theatre.actors[target].scene === project.theatre.actors[id]?.scene;
}
function validVisibilityTarget(target,project,kind,id) {
  if(typeof target!=='string'||target===id)return false;
  const scene=kind==='scenes'?id:project.theatre?.actors?.[id]?.scene;
  return !!scene && (!!project.theatre?.actors?.[target] && project.theatre.actors[target].scene===scene || !!project.theatre?.groups?.[target] && (project.theatre.scenes?.[scene]?.group_order||[]).includes(target));
}
function validCloneAttribute(project,entity,target,attribute) {
 return !['6','15'].includes(attribute) && validActorAttribute(project,entity,target,attribute);
}
function validDialogTarget(target,project,kind,id) {
 return target==='__self'||target!==id&&validActorTarget(project,{kind,id},target);
}
function parseExpression(node,ctx) {
 if(node.type==='CallExpression'&&node.callee.type==='Identifier'&&node.callee.name==='messageRef'){if(node.arguments.length!==1||node.arguments[0].type!=='Literal'||typeof node.arguments[0].value!=='string')ctx.fail(node,'messageRef requires a message string');return {type:'messageRef',message:node.arguments[0].value};}
 if(node.type==='CallExpression'&&node.callee.type==='Identifier'&&node.callee.name==='legacyScreenIs'){const a=node.arguments;if(a.length!==2||a[0].type!=='Literal'||!['true','false'].includes(a[0].value))ctx.fail(node,'Invalid legacy screen check');return {type:'legacyScreenIs',state:a[0].value,index:ctx.expression(a[1],ctx.scope)};}
 if(node.type==='CallExpression'&&node.callee.type==='Identifier'&&['legacyActorAttribute','legacyActorAttribute2'].includes(node.callee.name)){const a=node.arguments,entity={kind:ctx.kind,id:ctx.entityId};if(a.length!==2||a[0].type!=='Literal'||a[1].type!=='Literal'||!validActorTarget(ctx.project,entity,a[0].value)||!['0','1','2','3','4','5','7','8','9','10','11','12','13','14','15'].includes(a[1].value))ctx.fail(node,'Invalid legacy actor attribute');return {type:node.callee.name,target:a[0].value,attribute:a[1].value};}
 if(node.type==='CallExpression'&&node.callee.type==='Identifier'&&['choice','legacyChoice','legacyChoiceIndex'].includes(node.callee.name)){const type=node.callee.name,args=node.arguments;if(type==='choice'){if(args.length!==1||args[0].type!=='Literal'||!['select_content','select_index'].includes(args[0].value))ctx.fail(node,'Invalid choice type');return {type,option:args[0].value};}if(args.length)ctx.fail(node,`${type} takes no arguments`);return {type};}
 if(node.type!=='CallExpression'||node.callee.type!=='Identifier'||!['cloneIndex','cloneCount','cloneProperty'].includes(node.callee.name))return;
 const type=node.callee.name,args=node.arguments,entity={kind:ctx.kind,id:ctx.entityId};if(type==='cloneIndex'){if(args.length)ctx.fail(node,'cloneIndex takes no arguments');return {type};}
 if(args.length!==(type==='cloneCount'?1:3)||args[0].type!=='Literal'||!validActorTarget(ctx.project,entity,args[0].value))ctx.fail(node,'Invalid clone target');
 if(type==='cloneCount')return {type,target:args[0].value};
 if(args[2].type!=='Literal'||!validCloneAttribute(ctx.project,entity,args[0].value,args[2].value))ctx.fail(node,'Invalid clone property');return {type,target:args[0].value,index:ctx.expression(args[1],ctx.scope),attribute:args[2].value};
}
function compileExpression(node,ctx) {
 if(node.type==='messageRef'){if(typeof node.message!=='string')throw new Error('messageRef requires a message string');ctx.registerMessage(node.message);return ctx.add('broadcast_input',{MESSAGE:node.message},{is_shadow:true});}
 if(node.type==='legacyScreenIs'){if(!['true','false'].includes(node.state)||!node.index)throw new Error('Invalid legacy screen check');const id=ctx.add('check_sence',{options:node.state},{shadows:{index:ctx.numberShadow()}});ctx.expression(node.index,id,'index',ctx.scope);return id;}
 if(['legacyActorAttribute','legacyActorAttribute2'].includes(node.type)){if(!validActorTarget(ctx.project,ctx.entity,node.target)||!['0','1','2','3','4','5','7','8','9','10','11','12','13','14','15'].includes(node.attribute))throw new Error('Invalid legacy actor attribute');return ctx.add(node.type==='legacyActorAttribute'?'get':'get_2',{sprite:node.target,attribute:node.attribute});}
 if(['choice','legacyChoice','legacyChoiceIndex'].includes(node.type)){if(node.type==='choice'){if(!['select_content','select_index'].includes(node.option))throw new Error('Invalid choice type');return ctx.add('get_choice_or_index',{type:node.option});}return ctx.add(node.type==='legacyChoice'?'get_choice':'get_choice_index');}
 if(!['cloneIndex','cloneCount','cloneProperty'].includes(node.type))return;
 if(node.type==='cloneIndex')return ctx.add('get_current_clone_index');
 if(!validActorTarget(ctx.project,ctx.entity,node.target))throw new Error('Invalid clone target');
 if(node.type==='cloneCount')return ctx.add('get_clone_num',{sprite:node.target});
 if(!validCloneAttribute(ctx.project,ctx.entity,node.target,node.attribute)||!node.index)throw new Error('Invalid clone property');const id=ctx.add('get_clone_index_property',{sprite:node.target,attribute:node.attribute},{shadows:{index:ctx.numberShadow()}});ctx.expression(node.index,id,'index',ctx.scope);return id;
}
function decompileExpression(id,ctx) {
 if(ctx.block.type==='broadcast_input'){const b=ctx.block;if(!b.is_shadow||Object.keys(b.fields||{}).length!==1||typeof b.fields.MESSAGE!=='string'||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).length||ctx.children(id).length)ctx.failBlock(id,'invalid message selector');return {type:'messageRef',message:b.fields.MESSAGE};}
 if(ctx.block.type==='check_sence'){const b=ctx.block,inputs=ctx.children(id);if(Object.keys(b.fields||{}).length!==1||!['true','false'].includes(b.fields.options)||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).some(k=>k!=='index')||inputs.length!==1||inputs[0].type!=='input'||inputs[0].input_type!=='value'||inputs[0].input_name!=='index')ctx.failBlock(id,'invalid legacy screen check');return {type:'legacyScreenIs',state:b.fields.options,index:ctx.expression(ctx.input(id,'index','value'),ctx.scope)};}
 if(['get','get_2'].includes(ctx.block.type)){const b=ctx.block,f=b.fields||{};if(Object.keys(f).length!==2||!validActorTarget(ctx.project,{kind:ctx.kind,id:ctx.entityId},f.sprite)||!['0','1','2','3','4','5','7','8','9','10','11','12','13','14','15'].includes(f.attribute)||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).length||ctx.children(id).length)ctx.failBlock(id,'invalid legacy actor attribute');return {type:b.type==='get'?'legacyActorAttribute':'legacyActorAttribute2',target:f.sprite,attribute:f.attribute};}
 if(['get_choice_or_index','get_choice','get_choice_index'].includes(ctx.block.type)){const b=ctx.block,choice=b.type==='get_choice_or_index';if(Object.keys(b.fields||{}).length!==(choice?1:0)||(choice&&!['select_content','select_index'].includes(b.fields.type))||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).length||ctx.children(id).length)ctx.failBlock(id,'invalid choice expression');return choice?{type:'choice',option:b.fields.type}:{type:b.type==='get_choice'?'legacyChoice':'legacyChoiceIndex'};}
 const b=ctx.block,types={get_current_clone_index:'cloneIndex',get_clone_num:'cloneCount',get_clone_index_property:'cloneProperty'};if(!Object.hasOwn(types,b.type))return;const type=types[b.type];
 const fields=b.fields||{},inputs=ctx.children(id),entity={kind:ctx.kind,id:ctx.entityId},property=type==='cloneProperty';
 if(Object.keys(fields).length!==(type==='cloneIndex'?0:property?2:1)||(type!=='cloneIndex'&&!validActorTarget(ctx.project,entity,fields.sprite))||(property&&!validCloneAttribute(ctx.project,entity,fields.sprite,fields.attribute))||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).some(k=>!property||k!=='index')||inputs.length!==(property?1:0)||inputs.some(c=>c.type!=='input'||c.input_type!=='value'||c.input_name!=='index'))ctx.failBlock(id,'invalid clone expression schema');
 return type==='cloneIndex'?{type}:type==='cloneCount'?{type,target:fields.sprite}:{type,target:fields.sprite,attribute:fields.attribute,index:ctx.expression(ctx.input(id,'index','value'),ctx.scope)};
}
function parseStatement(name,args,ctx) {
  if(name==='tellActor'){if(args.length!==2||args[0].type!=='Literal'||!validActorTarget(ctx.project,{kind:ctx.kind,id:ctx.entityId},args[0].value)||args[0].value==='__self')ctx.fail(ctx.node,'tellActor requires another same-scene actor and callback');return {type:'tell',actorId:args[0].value,body:ctx.body(ctx.callback(args[1]),ctx.scope)};}
  if(name==='decreaseCoordinate'){if(args.length!==2||args[0].type!=='Literal'||!['x','y'].includes(args[0].value))ctx.fail(ctx.node,'decreaseCoordinate requires x or y and a value');return {type:'changeCoordinate',axis:args[0].value,direction:'decrease',value:ctx.expression(args[1],ctx.scope)};}
  if(name==='askAndChoose'){if(args.length<2||args.length>5)ctx.fail(ctx.node,'askAndChoose requires a question and 1 to 4 choices');return {type:name,question:ctx.expression(args[0],ctx.scope),choices:args.slice(1).map(arg=>ctx.expression(arg,ctx.scope))};}
  if(name==='rotateAround'){if(args.length!==2||args[0].type!=='Literal'||!validActorTarget(ctx.project,{kind:ctx.kind,id:ctx.entityId},args[0].value)||args[0].value==='__self')ctx.fail(ctx.node,'rotateAround requires another same-scene actor and degrees');return {type:name,target:args[0].value,degrees:ctx.expression(args[1],ctx.scope)};}
  if(name==='setLegacyCostume'){if(args.length!==1||args[0].type!=='Literal'||ctx.kind!=='actors'||!ctx.entity.styles?.includes(args[0].value))ctx.fail(ctx.node,'setLegacyCostume requires an existing actor costume ID');return {type:name,id:args[0].value};}
  if(name==='syncTell'){if(args.length!==2||args[0].type!=='Literal'||!validActorTarget(ctx.project,{kind:ctx.kind,id:ctx.entityId},args[0].value)||args[0].value==='__self')ctx.fail(ctx.node,'syncTell requires another same-scene actor and callback');return {type:name,target:args[0].value,body:ctx.body(ctx.callback(args[1]),ctx.scope)};}
  if(name==='cloneAt'){if(args.length!==3||args[0].type!=='Literal'||!validActorTarget(ctx.project,{kind:ctx.kind,id:ctx.entityId},args[0].value)||args[0].value==='__self')ctx.fail(ctx.node,'cloneAt requires another same-scene actor and coordinates');return {type:name,target:args[0].value,x:ctx.expression(args[1],ctx.scope),y:ctx.expression(args[2],ctx.scope)};}
  if(name==='setActorVisibility') {
    if(![2,3].includes(args.length)||args[0].type!=='Literal'||!validVisibilityTarget(args[0].value,ctx.project,ctx.kind,ctx.entityId)||args[1].type!=='Literal'||!['show','hide','grad_show','grad_hide'].includes(args[1].value)||(args[1].value.startsWith('grad_')?args.length!==3:args.length!==2))ctx.fail(ctx.node,'setActorVisibility requires a same-scene actor or group, visibility mode and duration for gradual modes');
    return {type:name,target:args[0].value,visibility:args[1].value,...(args.length===3?{time:ctx.expression(args[2],ctx.scope)}:{})};
  }
  if(name==='stageDialog') {
    if(args.length!==2||args[0].type!=='Literal'||!validDialogTarget(args[0].value,ctx.project,ctx.kind,ctx.entityId))ctx.fail(ctx.node,'stageDialog requires self or another actor in the same scene');
    return {type:name,target:args[0].value,text:ctx.expression(args[1],ctx.scope)};
  }
  if (['faceTarget','moveToTarget'].includes(name)) {
    if (args.length!==1 || args[0].type!=='Literal' || !validTarget(name,args[0].value,ctx.project,ctx.kind,ctx.entityId)) ctx.fail(ctx.node,`Invalid ${name} target`);
    return {type:name,target:args[0].value};
  }
  if(name==='broadcast') { if(args.length!==1)ctx.fail(ctx.node,'broadcast requires a message'); return args[0].type==='Literal'&&typeof args[0].value==='string'?{type:'broadcast',message:args[0].value}:{type:'broadcast',messageValue:ctx.expression(args[0],ctx.scope)}; }
  if (!Object.hasOwn(specs,name)) return;
  const spec=specs[name],fields=spec.fields||[],inputs=spec.inputs||[];
  if(args.length!==fields.length+inputs.length)ctx.fail(ctx.node,`${name} expects ${fields.length+inputs.length} arguments`);
  const result={type:name};
  fields.forEach(([key,,values],i)=>{if(args[i].type!=='Literal'||!values.includes(args[i].value))ctx.fail(args[i],`Invalid ${name} ${key}`);result[key]=args[i].value;});
  inputs.forEach(([key],i)=>{result[key]=ctx.expression(args[i+fields.length],ctx.scope)});
  return result;
}
function compileStatement(node,ctx) {
  if(node.type==='askAndChoose'){if(!node.question||!Array.isArray(node.choices)||node.choices.length<1||node.choices.length>4)throw new Error('askAndChoose requires a question and 1 to 4 choices');const names=['question',...node.choices.map((_,i)=>`CHOICE${i}`)],shadows=Object.fromEntries(names.map(name=>[name,`<shadow type="text" id="${ctx.randomUUID()}"><field name="TEXT"/></shadow>`]));const id=ctx.add('ask_and_choose',{}, {mutation:`<mutation items="${node.choices.length}"/>`,shadows});ctx.expression(node.question,id,'question',ctx.scope);node.choices.forEach((value,i)=>ctx.expression(value,id,`CHOICE${i}`,ctx.scope));return id;}
  if(node.type==='rotateAround'){if(!validActorTarget(ctx.project,ctx.entity,node.target)||node.target==='__self'||!node.degrees)throw new Error('Invalid rotateAround arguments');const id=ctx.add('self_rotate_around',{sprite:node.target},{shadows:{degrees:ctx.numberShadow()}});ctx.expression(node.degrees,id,'degrees',ctx.scope);return id;}
  if(node.type==='setLegacyCostume'){if(ctx.entity.kind!=='actors'||!ctx.project.theatre.actors?.[ctx.entity.id]?.styles?.includes(node.id))throw new Error('Invalid legacy costume ID');return ctx.add('set_costume_by_id',{sid:node.id});}
  if(node.type==='syncTell'){if(!validActorTarget(ctx.project,ctx.entity,node.target)||node.target==='__self'||!Array.isArray(node.body))throw new Error('Invalid syncTell arguments');const id=ctx.add('sync_tell',{sprite:node.target},{shadows:{DO:''}});ctx.chainInto(node.body,id,{type:'input',input_type:'statement',input_name:'DO'},ctx.scope);return id;}
  if(node.type==='cloneAt'){if(!validActorTarget(ctx.project,ctx.entity,node.target)||node.target==='__self'||!node.x||!node.y)throw new Error('Invalid cloneAt arguments');const id=ctx.add('clone',{sprite:node.target},{shadows:{x:ctx.numberShadow(),y:ctx.numberShadow()}});ctx.expression(node.x,id,'x',ctx.scope);ctx.expression(node.y,id,'y',ctx.scope);return id;}
  if(node.type==='setActorVisibility') {
    const gradual=['grad_show','grad_hide'].includes(node.visibility);
    if(!validVisibilityTarget(node.target,ctx.project,ctx.entity.kind,ctx.entity.id)||!['show','hide','grad_show','grad_hide'].includes(node.visibility)||gradual!==!!node.time)throw new Error('Invalid setActorVisibility arguments');
    const id=ctx.add('set_entity_show_hide',{sprite:node.target,type:node.visibility},{mutation:`<mutation need_text="${gradual}"/>`,shadows:gradual?{time:ctx.numberShadow()}:{} });if(gradual)ctx.expression(node.time,id,'time',ctx.scope);return id;
  }
  if(node.type==='stageDialog') {
    if(!validDialogTarget(node.target,ctx.project,ctx.entity.kind,ctx.entity.id)||!node.text)throw new Error('Invalid stageDialog target or text');
    const id=ctx.add('create_stage_dialog',{actor:node.target},{shadows:{text:`<shadow type="text" id="${ctx.randomUUID()}"><field name="TEXT"/></shadow>`}});ctx.expression(node.text,id,'text',ctx.scope);return id;
  }
  if (['faceTarget','moveToTarget'].includes(node.type)) {
    if(!validTarget(node.type,node.target,ctx.project,ctx.entity.kind,ctx.entity.id)) throw new Error(`Invalid ${node.type} target`);
    return ctx.add(node.type==='faceTarget'?'self_face_to':'self_move_specify',{[node.type==='faceTarget'?'sprite':'target']:node.target});
  }
  if(node.type==='broadcast') { if(typeof node.message!=='string'&&!node.messageValue)throw new Error('broadcast requires a message'); if(typeof node.message==='string')ctx.registerMessage(node.message);const selector=node.messageValue?.type==='messageRef'; const id=ctx.add('self_broadcast',{}, {shadows:{message:selector?`<shadow type="broadcast_input" id="${ctx.randomUUID()}"><field name="MESSAGE"/></shadow>`:`<shadow type="text" id="${ctx.randomUUID()}"><field name="TEXT"/></shadow>`}}); ctx.expression(typeof node.message==='string'?{type:'text',value:node.message}:node.messageValue,id,'message',ctx.scope); return id; }
  if(!Object.hasOwn(specs,node.type))return;
  const spec=specs[node.type], fields={}, shadows={};
  for(const [key,field,values] of spec.fields||[]){if(!values.includes(node[key]))throw new Error(`Invalid ${node.type} ${key}`);fields[field]=node[key];}
  for(const [key,input,kind] of spec.inputs||[]){if(!node[key])throw new Error(`${node.type} requires ${key}`);shadows[input]=kind==='text'?`<shadow type="text" id="${ctx.randomUUID()}"><field name="TEXT"/></shadow>`:ctx.numberShadow();}
  const id=ctx.add(spec.block,fields,{shadows});
  for(const [key,input] of spec.inputs||[])ctx.expression(node[key],id,input,ctx.scope);
  return id;
}
function decompileStatement(id,ctx) {
  if(ctx.block.type==='ask_and_choose'){const b=ctx.block,match=/^<mutation items="([1-4])"\s*(?:\/>|><\/mutation>)$/.exec(b.mutation||''),count=match?Number(match[1]):0,names=['question',...Array.from({length:count},(_,i)=>`CHOICE${i}`)],inputs=ctx.children(id).filter(c=>c.type==='input');if(!count||Object.keys(b.fields||{}).length||b.is_output!==null||Object.keys(b.shadows||{}).some(k=>!names.includes(k))||inputs.length!==names.length||inputs.some(c=>c.input_type!=='value'||!names.includes(c.input_name))||new Set(inputs.map(c=>c.input_name)).size!==names.length)ctx.failBlock(id,'invalid ask and choose schema');return {type:'askAndChoose',question:ctx.expression(ctx.input(id,'question','value'),ctx.scope),choices:Array.from({length:count},(_,i)=>ctx.expression(ctx.input(id,`CHOICE${i}`,'value'),ctx.scope))};}
  if(ctx.block.type==='self_rotate_around'){const b=ctx.block,inputs=ctx.children(id).filter(c=>c.type==='input');if(Object.keys(b.fields||{}).length!==1||!validActorTarget(ctx.project,{kind:ctx.kind,id:ctx.entityId},b.fields.sprite)||b.fields.sprite==='__self'||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).some(k=>k!=='degrees')||inputs.length!==1||inputs[0].input_type!=='value'||inputs[0].input_name!=='degrees')ctx.failBlock(id,'invalid rotate around schema');return {type:'rotateAround',target:b.fields.sprite,degrees:ctx.expression(ctx.input(id,'degrees','value'),ctx.scope)};}
  if(ctx.block.type==='set_costume_by_id'){const b=ctx.block,value=b.fields?.sid;if(ctx.kind!=='actors'||!ctx.project.theatre.actors?.[ctx.entityId]?.styles?.includes(value)||Object.keys(b.fields||{}).length!==1||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).length||ctx.children(id).some(c=>c.type==='input'))ctx.failBlock(id,'invalid legacy costume schema');return {type:'setLegacyCostume',id:value};}
  if(ctx.block.type==='sync_tell'){const b=ctx.block,inputs=ctx.children(id).filter(c=>c.type==='input');if(Object.keys(b.fields||{}).length!==1||!validActorTarget(ctx.project,{kind:ctx.kind,id:ctx.entityId},b.fields.sprite)||b.fields.sprite==='__self'||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).some(k=>k!=='DO')||inputs.length>1||inputs.some(c=>c.input_type!=='statement'||c.input_name!=='DO'))ctx.failBlock(id,'invalid sync tell schema');return {type:'syncTell',target:b.fields.sprite,body:inputs.length?ctx.statementChain(inputs[0].child,ctx.scope):[]};}
  if(ctx.block.type==='clone'){const b=ctx.block,inputs=ctx.children(id).filter(c=>c.type==='input');if(Object.keys(b.fields||{}).length!==1||!validActorTarget(ctx.project,{kind:ctx.kind,id:ctx.entityId},b.fields.sprite)||b.fields.sprite==='__self'||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).some(k=>!['x','y'].includes(k))||inputs.length!==2||inputs.some(c=>c.input_type!=='value'||!['x','y'].includes(c.input_name))||new Set(inputs.map(c=>c.input_name)).size!==2)ctx.failBlock(id,'invalid clone schema');return {type:'cloneAt',target:b.fields.sprite,x:ctx.expression(ctx.input(id,'x','value'),ctx.scope),y:ctx.expression(ctx.input(id,'y','value'),ctx.scope)};}
  if(ctx.block.type==='set_entity_show_hide') {
    const b=ctx.block,target=b.fields?.sprite,visibility=b.fields?.type,gradual=['grad_show','grad_hide'].includes(visibility),inputs=ctx.children(id).filter(c=>c.type==='input');
    if(Object.keys(b.fields||{}).length!==2||!validVisibilityTarget(target,ctx.project,ctx.kind,ctx.entityId)||!['show','hide','grad_show','grad_hide'].includes(visibility)||!(new RegExp(`^<mutation(?: time="[^"<>]*")? need_text="${gradual}"\\s*(?:\\/>|><\\/mutation>)$`)).test(b.mutation||'')||b.is_output!==null||Object.keys(b.shadows||{}).some(k=>!gradual||k!=='time')||inputs.length!==(gradual?1:0)||inputs.some(c=>c.input_type!=='value'||c.input_name!=='time'))ctx.failBlock(id,'unsupported entity visibility schema');
    return {type:'setActorVisibility',target,visibility,...(gradual?{time:ctx.expression(ctx.input(id,'time','value'),ctx.scope)}:{})};
  }
  if(ctx.block.type==='create_stage_dialog') {
    const b=ctx.block,target=b.fields?.actor,children=ctx.children(id).filter(c=>c.type==='input');
    if(Object.keys(b.fields||{}).length!==1||!validDialogTarget(target,ctx.project,ctx.kind,ctx.entityId)||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).some(k=>k!=='text')||children.length!==1||children[0].input_type!=='value'||children[0].input_name!=='text')ctx.failBlock(id,'invalid stage dialog schema');
    return {type:'stageDialog',target,text:ctx.expression(ctx.input(id,'text','value'),ctx.scope)};
  }
  if (['self_face_to','self_move_specify'].includes(ctx.block.type)) {
    const type=ctx.block.type==='self_face_to'?'faceTarget':'moveToTarget',field=type==='faceTarget'?'sprite':'target',b=ctx.block,target=b.fields?.[field];
    if(Object.keys(b.fields||{}).length!==1 || !validTarget(type,target,ctx.project,ctx.kind,ctx.entityId) || (b.mutation||'')!=='' || Object.keys(b.shadows||{}).length || b.is_output!==null || ctx.children(id).some(c=>c.type==='input'))ctx.failBlock(id,`invalid ${b.type} target/schema`);
    return {type,target};
  }
  if(ctx.block.type==='self_broadcast') { const b=ctx.block, children=ctx.children(id).filter(c=>c.type==='input'); if(Object.keys(b.fields||{}).length || (b.mutation||'')!=='' || b.is_output!==null || Object.keys(b.shadows||{}).some(k=>k!=='message') || children.length!==1 || children[0].input_type!=='value' || children[0].input_name!=='message')ctx.failBlock(id,'invalid broadcast schema'); const message=ctx.expression(ctx.input(id,'message','value'),ctx.scope); return message.type==='text'?{type:'broadcast',message:message.value}:{type:'broadcast',messageValue:message}; }
  const pair=byBlock.get(ctx.block.type);if(!pair)return;
  const [type,spec]=pair,fields=spec.fields||[],inputs=spec.inputs||[],names=inputs.map(x=>x[1]),actual=ctx.block.fields||{},connections=ctx.children(id),values=connections.filter(x=>x.type==='input');
  if(Object.keys(actual).length!==fields.length||fields.some(([,field,allowed])=>!allowed.includes(actual[field]))||(ctx.block.mutation||'')!==''||ctx.block.is_output!==null||Object.keys(ctx.block.shadows||{}).some(k=>!names.includes(k))||values.length!==names.length||values.some(c=>c.input_type!=='value'||!names.includes(c.input_name))||new Set(values.map(c=>c.input_name)).size!==names.length||(spec.terminal&&connections.some(c=>c.type==='next')))ctx.failBlock(id,`invalid ${ctx.block.type} schema`);
  const result={type};fields.forEach(([key,field])=>{result[key]=actual[field]});inputs.forEach(([key,input])=>{result[key]=ctx.expression(ctx.input(id,input,'value'),ctx.scope)});return result;
}
function parseEvent(item,ctx) {
 const mouse=item.expression;if(item.type==='ExpressionStatement'&&mouse?.type==='CallExpression'&&mouse.callee.type==='Identifier'&&mouse.callee.name==='onSelfMouse'){const args=mouse.arguments;if(args.length!==2||args[0].type!=='Literal'||!['mouse_click','mouse_down','mouse_up'].includes(args[0].value))ctx.fail(item,'Invalid self mouse event');return {event:'selfMouse',action:args[0].value,body:ctx.body(ctx.callback(args[1]),new Set())};}
 const call=item.expression;if(item.type!=='ExpressionStatement'||call?.type!=='CallExpression'||call.callee.type!=='Identifier'||!['onKey','onSwipe'].includes(call.callee.name))return;
 const isKey=call.callee.name==='onKey',args=call.arguments;
 if(args.length!==(isKey?3:2)||args[0].type!=='Literal'||(isKey?(!['down','up'].includes(args[0].value)||args[1].type!=='Literal'||typeof args[1].value!=='string'||!(/^[0-9]+$/.test(args[1].value)||args[1].value==='any')):!['up','down','left','right'].includes(args[0].value)))ctx.fail(item,`Invalid ${call.callee.name} arguments`);
 return isKey?{event:'key',action:args[0].value,key:args[1].value,body:ctx.body(ctx.callback(args[2]),new Set())}:{event:'swipe',direction:args[0].value,body:ctx.body(ctx.callback(args[1]),new Set())};
}
function compileEvent(script,ctx) {
 if(script.event==='selfMouse'){if(!['mouse_click','mouse_down','mouse_up'].includes(script.action))throw new Error('Invalid self mouse event');return {id:ctx.add('self_on_tap',{type:script.action},{shadows:{DO:''}}),connection:{type:'input',input_type:'statement',input_name:'DO'}};}
 if(!['key','swipe'].includes(script.event))return;
 let block,fields;
 if(script.event==='key'){if(!['down','up'].includes(script.action)||typeof script.key!=='string'||!(/^[0-9]+$/.test(script.key)||script.key==='any'))throw new Error('Invalid key event');block='on_keydown';fields={key_event_type:script.action,key:script.key};}
 else {if(!['up','down','left','right'].includes(script.direction))throw new Error('Invalid swipe direction');block='on_swipe';fields={type:script.direction};}
 return {id:ctx.add(block,fields,{shadows:{DO:''}}),connection:{type:'input',input_type:'statement',input_name:'DO'}};
}
function decompileEvent(id,ctx) {
 if(ctx.block.type==='self_on_tap'){const b=ctx.block,children=ctx.children(id);if(Object.keys(b.fields||{}).length!==1||!['mouse_click','mouse_down','mouse_up'].includes(b.fields.type)||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).some(k=>k!=='DO')||children.length>1||children.some(c=>c.type!=='input'||c.input_type!=='statement'||c.input_name!=='DO'))ctx.failBlock(id,'invalid self mouse event');return {event:'selfMouse',action:b.fields.type,body:children.length?ctx.statementChain(children[0].child):[]};}
 const block=ctx.block;if(!['on_keydown','on_swipe'].includes(block.type))return;
 const fields=block.fields||{},key=block.type==='on_keydown',children=ctx.children(id);
 if(Object.keys(fields).length!==(key?2:1)||(key?(!['down','up'].includes(fields.key_event_type)||typeof fields.key!=='string'||!(/^[0-9]+$/.test(fields.key)||fields.key==='any')):!['up','down','left','right'].includes(fields.type))||(block.mutation||'')!==''||block.is_output!==null||Object.keys(block.shadows||{}).some(k=>k!=='DO')||children.length>1||children.some(c=>c.type!=='input'||c.input_type!=='statement'||c.input_name!=='DO'))ctx.failBlock(id,`invalid ${block.type} schema`);
 const body=children.length?ctx.statementChain(children[0].child):[];
 return key?{event:'key',action:fields.key_event_type,key:fields.key,body}:{event:'swipe',direction:fields.type,body};
}
module.exports={reserved,booleanTypes,terminalTypes,forbiddenInWarp,parseExpression,compileExpression,decompileExpression,parseStatement,compileStatement,decompileStatement,parseEvent,compileEvent,decompileEvent,specs};
