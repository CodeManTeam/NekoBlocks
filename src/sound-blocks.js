'use strict';
const { randomUUID } = require('node:crypto');
const specs = {
  playSound: {block:'play_audio_2', inputs:[['audio','audio','audio']]},
  playSoundAndWait: {block:'play_audio_and_wait_2', inputs:[['audio','audio','audio']]},
  stopSound: {block:'stop_audio_2', inputs:[['audio','audio','allAudio']]},
  setSoundProperty: {block:'set_volume_or_rate_2', fields:[['property','audio_key',['volume','rate']]], inputs:[['audio','audio','allAudio'],['value','audio_value','number']]},
  changeSoundProperty: {block:'change_volume_or_rate_2', fields:[['property','audio_key',['volume','rate']],['direction','increase',['increase','decrease']]], inputs:[['audio','audio','allAudio'],['value','audio_value','number']]},
  speak: {block:'play_words_audio', inputs:[['text','text','text']]},
  speakAndWait: {block:'play_words_audio_wait', inputs:[['text','text','text']]},
  askAndRecord: {block:'self_ask_record', inputs:[['text','TEXT','text']]},
  playRecording: {block:'play_ask_record', inputs:[]},
  setSpeechLanguage: {block:'set_speaking_language', fields:[['language','language',['english','chinese','french','spanish','japanese']]], inputs:[]},
  stopAllSounds: {block:'stop_all_audios', inputs:[]},
  waitBeats: {block:'midi_wait', inputs:[['beats','beats','number']]},
  playNumberNote: {block:'midi_play_num_note', inputs:[['note','num_note','number'],['beats','beats','number']]},
  playMidi: {block:'play_midimusic', inputs:[['music','midimusic','text']]},
  playMidiAndWait: {block:'play_midimusic_till_end', inputs:[['music','midimusic','text']]},
  stopMidi: {block:'stop_midimusic', inputs:[['music','midimusic','text']]},
  setMidiInstrument: {block:'set_midimusic_instrument', fields:[['instrument','instrument',['electric','piano','guitar','game','dream','joker']]], inputs:[['music','midimusic','text']]},
  setMidiSpeed: {block:'set_midimusic_speed', inputs:[['speed','speed','number']]}

};
const byBlock = new Map(Object.entries(specs).map(([name, spec]) => [spec.block, [name, spec]]));
const legacySounds={playLegacySound:'play_audio',playLegacySoundAndWait:'play_audio_and_wait',setLegacySoundProperty:'set_volume_or_rate',changeLegacySoundProperty:'change_volume_or_rate'};
const reserved = [...Object.keys(specs), ...Object.keys(legacySounds), 'onMidiNote', 'onMidiColumn', 'playMidiColumns', 'midiColumnNotes', 'midiBeat', 'soundRef', 'allSoundRef', 'midiRef', 'anyMidiRef', 'allMidiRef', 'midiNote', 'playNamedNote','diatonicNote'];
const diatonicNotes=['C3','D3','E3','F3','G3','A3','B3','C4','D4','E4','F4','G4','A4','B4','C5','D5','E5','F5','G5','A5','B5','C6'];
const validNoteIndex = value => typeof value==='string' && /^(0|[1-9][0-9]?)$/.test(value) && Number(value)<88;
const selectors={soundRef:['get_audios','sound_id'],allSoundRef:['get_whole_audios','sound_id'],midiRef:['get_midis','midimusic_id'],anyMidiRef:['get_any_midis','midimusic_id'],allMidiRef:['get_whole_midis','midimusic_id']};
function validSelector(type,id,project) {
 if(typeof id!=='string')return false;
 if(type==='allSoundRef'&&id==='all'||type==='allMidiRef'&&id==='all'||type==='anyMidiRef'&&id==='any')return true;
 if(type==='soundRef'||type==='allSoundRef')return !!project.audio?.[id];
 const midis=project.midimusic;return Array.isArray(midis)?midis.some(v=>Array.isArray(v)?v[0]===id&&v.length===2&&v[1]&&typeof v[1]==='object':v?.id===id):!!midis?.[id];
}
function parseExpression(node,ctx) {
 if(node.type==='CallExpression'&&node.callee.type==='Identifier'&&node.callee.name==='diatonicNote'){if(node.arguments.length!==1||node.arguments[0].type!=='Literal'||!diatonicNotes.includes(node.arguments[0].value))ctx.fail(node,'Invalid diatonic note');return {type:'diatonicNote',note:node.arguments[0].value};}
 if(node.type==='CallExpression'&&node.callee.type==='Identifier'&&node.callee.name==='midiNote') {if(node.arguments.length!==1||node.arguments[0].type!=='Literal'||!validNoteIndex(node.arguments[0].value))ctx.fail(node,'midiNote requires a note index string from 0 to 87');return {type:'midiNote',index:node.arguments[0].value};}
 if(node.type==='CallExpression'&&node.callee.type==='Identifier'&&Object.hasOwn(selectors,node.callee.name)) {const type=node.callee.name;if(node.arguments.length!==1||node.arguments[0].type!=='Literal'||!validSelector(type,node.arguments[0].value,ctx.project))ctx.fail(node,`${type} requires an existing resource ID or supported special value`);return {type,id:node.arguments[0].value};}
 if(node.type!=='CallExpression'||node.callee.type!=='Identifier'||!['midiColumnNotes','midiBeat'].includes(node.callee.name))return;
 const note=node.callee.name==='midiColumnNotes';if(node.arguments.length!==(note?2:1))ctx.fail(node,`${node.callee.name} has invalid arguments`);
 return {type:node.callee.name,music:ctx.expression(node.arguments[0],ctx.scope),...(note?{index:ctx.expression(node.arguments[1],ctx.scope)}:{})};
}
function compileExpression(node,ctx) {
 if(node.type==='diatonicNote'){if(!diatonicNotes.includes(node.note))throw new Error('Invalid diatonic note');return ctx.add('get_notes',{note:node.note},{is_shadow:true});}
 if(node.type==='midiNote'){if(!validNoteIndex(node.index))throw new Error('Invalid midiNote index');return ctx.add('midi_get',{midi:node.index});}
 if(Object.hasOwn(selectors,node.type)){if(!validSelector(node.type,node.id,ctx.project))throw new Error(`Invalid ${node.type} resource`);const [block,field]=selectors[node.type];return ctx.add(block,{[field]:node.id},{is_shadow:true});}
 if(!['midiColumnNotes','midiBeat'].includes(node.type))return;
 const note=node.type==='midiColumnNotes',shadows={midimusic:`<shadow type="text" id="${randomUUID()}"><field name="TEXT"/></shadow>`,...(note?{INDEX:ctx.numberShadow()}:{})};
 const id=ctx.add('midimusic_column_tag',{TYPE:note?'note':'beat'},{shadows});ctx.expression(node.music,id,'midimusic',ctx.scope);if(note)ctx.expression(node.index,id,'INDEX',ctx.scope);return id;
}
function decompileExpression(id,ctx) {
 if(ctx.block.type==='get_notes'){const b=ctx.block;if(!b.is_shadow||Object.keys(b.fields||{}).length!==1||!diatonicNotes.includes(b.fields.note)||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).length||ctx.children(id).length)ctx.failBlock(id,'invalid diatonic note schema');return {type:'diatonicNote',note:b.fields.note};}
 if(ctx.block.type==='midi_get'){const b=ctx.block;if(Object.keys(b.fields||{}).length!==1||!validNoteIndex(b.fields.midi)||(b.mutation||'')!==''||Object.keys(b.shadows||{}).length||b.is_output!==null||ctx.children(id).length)ctx.failBlock(id,'invalid midi_get schema');return {type:'midiNote',index:b.fields.midi};}
 const b=ctx.block,entry=Object.entries(selectors).find(([,spec])=>spec[0]===b.type);if(entry){const [type,[,field]]=entry;if(!b.is_shadow||Object.keys(b.fields||{}).length!==1||!validSelector(type,b.fields[field],ctx.project)||(b.mutation||'')!==''||Object.keys(b.shadows||{}).length||b.is_output!==null||ctx.children(id).length)ctx.failBlock(id,'invalid media selector schema');return {type,id:b.fields[field]};}if(b.type!=='midimusic_column_tag')return;
 const note=b.fields?.TYPE==='note',beat=b.fields?.TYPE==='beat',allowed=['midimusic',...(note?['INDEX']:[])],children=ctx.children(id);
 if(!(note||beat)||Object.keys(b.fields||{}).length!==1||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).some(k=>!allowed.includes(k))||children.length!==allowed.length||children.some(c=>c.type!=='input'||c.input_type!=='value'||!allowed.includes(c.input_name))||new Set(children.map(c=>c.input_name)).size!==allowed.length)ctx.failBlock(id,'invalid MIDI column tag schema');
 return {type:note?'midiColumnNotes':'midiBeat',music:ctx.expression(ctx.input(id,'midimusic','value'),ctx.scope),...(note?{index:ctx.expression(ctx.input(id,'INDEX','value'),ctx.scope)}:{})};
}
function parseStatement(name, args, ctx) {
  if(Object.hasOwn(legacySounds,name)){const property=name.includes('Property');if(args.length!==(property?3:1)||args[0].type!=='Literal'||!(validSelector('soundRef',args[0].value,ctx.project)||args[0].value==='nothing')||(property&&(args[1].type!=='Literal'||!['volume','rate'].includes(args[1].value))))ctx.fail(ctx.node,'Invalid legacy sound arguments');return {type:name,audio:args[0].value,...(property?{property:args[1].value,value:ctx.expression(args[2],ctx.scope)}:{})};}
  if(name==='playNamedNote'){if(args.length!==2||args[0].type!=='Literal'||!validNoteIndex(args[0].value))ctx.fail(ctx.node,'playNamedNote requires a note index string from 0 to 87 and beats');return {type:name,index:args[0].value,beats:ctx.expression(args[1],ctx.scope)};}
  if(name==='playMidiColumns') { if(![2,3].includes(args.length))ctx.fail(ctx.node,'playMidiColumns requires music, first column and optional last column'); return {type:name,music:ctx.expression(args[0],ctx.scope),from:ctx.expression(args[1],ctx.scope),...(args.length===3?{to:ctx.expression(args[2],ctx.scope)}:{})}; }
  if (!Object.hasOwn(specs, name)) return;
  const spec = specs[name];
  const fields = spec.fields || [];
  if (args.length !== fields.length + spec.inputs.length) ctx.fail(ctx.node, `${name} expects ${fields.length + spec.inputs.length} arguments`);
  const result = {type:name};
  fields.forEach(([key,,values], i) => { if (args[i].type !== 'Literal' || !values.includes(args[i].value)) ctx.fail(args[i], `Invalid ${name} ${key}`); result[key] = args[i].value; });
  spec.inputs.forEach(([key],i) => { result[key] = ctx.expression(args[i+fields.length], ctx.scope); });
  return result;
}
function compileStatement(node, ctx) {
  if(Object.hasOwn(legacySounds,node.type)){const property=node.type.includes('Property');if(!(validSelector('soundRef',node.audio,ctx.project)||node.audio==='nothing')||(property&&(!['volume','rate'].includes(node.property)||!node.value)))throw new Error('Invalid legacy sound arguments');const id=ctx.add(legacySounds[node.type],{audio:node.audio,...(property?{audio_key:node.property}:{})},{shadows:property?{audio_value:ctx.numberShadow()}:{}});if(property)ctx.expression(node.value,id,'audio_value',ctx.scope);return id;}
  if(node.type==='playNamedNote'){if(!validNoteIndex(node.index)||!node.beats)throw new Error('Invalid playNamedNote arguments');const id=ctx.add('midi_play_note',{note:node.index},{shadows:{beats:ctx.numberShadow()}});ctx.expression(node.beats,id,'beats',ctx.scope);return id;}
  if(node.type==='playMidiColumns') { if(!node.music||!node.from)throw new Error('playMidiColumns requires music and first column'); const shadows={midimusic:`<shadow type="text" id="${randomUUID()}"><field name="TEXT"/></shadow>`,FROM:ctx.numberShadow(),...(node.to?{TO:ctx.numberShadow()}:{})};const id=ctx.add('play_midimusic_column',{}, {mutation:`<mutation items="${node.to?2:1}"/>`,shadows}); ctx.expression(node.music,id,'midimusic',ctx.scope);ctx.expression(node.from,id,'FROM',ctx.scope);if(node.to)ctx.expression(node.to,id,'TO',ctx.scope);return id; }
  if (!Object.hasOwn(specs, node.type)) return;
  const spec = specs[node.type];
  const fields = {};
  for (const [key, field, values] of spec.fields || []) { if (!values.includes(node[key])) throw new Error(`Invalid ${node.type} ${key}`); fields[field] = node[key]; }
  const shadows = {};
  for (const [key, name, type] of spec.inputs) {
    if (!node[key] || typeof node[key] !== 'object') throw new Error(`${node.type} requires ${key}`);
    shadows[name] = type === 'number' ? ctx.numberShadow() : type === 'text' ? `<shadow type="text" id="${randomUUID()}"><field name="TEXT"/></shadow>` : `<shadow type="${type === 'audio' ? 'get_audios' : 'get_whole_audios'}" id="${randomUUID()}"></shadow>`;
  }
  const id = ctx.add(spec.block, fields, { shadows });
  for (const [key, name] of spec.inputs) ctx.expression(node[key], id, name, ctx.scope);
  return id;
}
function decompileStatement(id, ctx) {
  const legacy=Object.entries(legacySounds).find(([,block])=>block===ctx.block.type);if(legacy){const [type]=legacy,b=ctx.block,property=type.includes('Property'),inputs=ctx.children(id).filter(c=>c.type==='input');if(Object.keys(b.fields||{}).length!==(property?2:1)||!(validSelector('soundRef',b.fields.audio,ctx.project)||b.fields.audio==='nothing')||(property&&!['volume','rate'].includes(b.fields.audio_key))||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).some(k=>!property||k!=='audio_value')||inputs.length!==(property?1:0)||inputs.some(c=>c.input_type!=='value'||c.input_name!=='audio_value'))ctx.failBlock(id,'invalid legacy sound schema');return {type,audio:b.fields.audio,...(property?{property:b.fields.audio_key,value:ctx.expression(ctx.input(id,'audio_value','value'),ctx.scope)}:{})};}
  if(ctx.block.type==='midi_play_note'){const b=ctx.block,children=ctx.children(id).filter(c=>c.type==='input');if(Object.keys(b.fields||{}).length!==1||!validNoteIndex(b.fields.note)||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).some(k=>k!=='beats')||children.length!==1||children[0].input_type!=='value'||children[0].input_name!=='beats')ctx.failBlock(id,'invalid midi_play_note schema');return {type:'playNamedNote',index:b.fields.note,beats:ctx.expression(ctx.input(id,'beats','value'),ctx.scope)};}
  if(ctx.block.type==='play_midimusic_column') {const b=ctx.block,match=/^<mutation items="([12])"\s*(?:\/>|><\/mutation>)$/.exec(b.mutation||''),count=match?Number(match[1]):0,keys=['midimusic','FROM',...(count===2?['TO']:[])],children=ctx.children(id).filter(c=>c.type==='input'); if(!count||Object.keys(b.fields||{}).length||b.is_output!==null||Object.keys(b.shadows||{}).some(k=>!keys.includes(k))||children.length!==keys.length||children.some(c=>c.input_type!=='value'||!keys.includes(c.input_name))||new Set(children.map(c=>c.input_name)).size!==keys.length)ctx.failBlock(id,'invalid MIDI column schema'); return {type:'playMidiColumns',music:ctx.expression(ctx.input(id,'midimusic','value'),ctx.scope),from:ctx.expression(ctx.input(id,'FROM','value'),ctx.scope),...(count===2?{to:ctx.expression(ctx.input(id,'TO','value'),ctx.scope)}:{})}; }
  const match = byBlock.get(ctx.block.type); if (!match) return;
  const [type,spec] = match, fields = spec.fields || [], actual = ctx.block.fields || {};
  const inputs = ctx.children(id).filter(c=>c.type==='input'), names = spec.inputs.map(x=>x[1]);
  if (Object.keys(actual).length !== fields.length || fields.some(([,field,values])=>!values.includes(actual[field])) || (ctx.block.mutation||'') !== '' || ctx.block.is_output !== null || Object.keys(ctx.block.shadows||{}).some(n=>!names.includes(n)) || inputs.length !== names.length || inputs.some(x=>x.input_type!=='value'||!names.includes(x.input_name)) || new Set(inputs.map(x=>x.input_name)).size !== names.length) ctx.failBlock(id, `invalid ${ctx.block.type} schema`);
  const result = {type};
  fields.forEach(([key,field])=>{result[key]=actual[field]});
  spec.inputs.forEach(([key,name])=>{result[key]=ctx.expression(ctx.input(id,name,'value'),ctx.scope)});
  return result;
}
const forbiddenInWarp = ['playSound', 'playLegacySound', 'stopSound', 'speak', 'playRecording', 'stopAllSounds'];
function parseEvent(item,ctx) {
 const call=item.expression;if(item.type!=='ExpressionStatement'||call?.type!=='CallExpression'||call.callee.type!=='Identifier'||!['onMidiNote','onMidiColumn'].includes(call.callee.name))return;
 if(call.arguments.length!==3)ctx.fail(item,`${call.callee.name} requires music, value and callback`);
 const scope=new Set(), music=ctx.expression(call.arguments[0],scope), value=ctx.expression(call.arguments[1],scope), body=ctx.body(ctx.callback(call.arguments[2]),scope);
 return {event:call.callee.name,music,value,body};
}
function compileEvent(script,ctx) {
 if(!['onMidiNote','onMidiColumn'].includes(script.event))return;
 const note=script.event==='onMidiNote', second=note?'note':'column_num';
 const id=ctx.add(note?'on_midimusic_play_note':'on_midimusic_play_columns',{}, {shadows:{midimusic:`<shadow type="text" id="${randomUUID()}"><field name="TEXT"/></shadow>`,[second]:ctx.numberShadow(),DO:''}});
 ctx.expression(script.music,id,'midimusic');ctx.expression(script.value,id,second);
 return {id,connection:{type:'input',input_type:'statement',input_name:'DO'}};
}
function decompileEvent(id,ctx) {
 const b=ctx.block;if(!['on_midimusic_play_note','on_midimusic_play_columns'].includes(b.type))return;
 const note=b.type==='on_midimusic_play_note', second=note?'note':'column_num', allowed=['midimusic',second,'DO'], children=ctx.children(id);
 if(Object.keys(b.fields||{}).length||(b.mutation||'')!==''||b.is_output!==null||Object.keys(b.shadows||{}).some(k=>!allowed.includes(k))||children.some(c=>c.type!=='input'||!allowed.includes(c.input_name))||children.filter(c=>c.input_name==='midimusic'&&c.input_type==='value').length!==1||children.filter(c=>c.input_name===second&&c.input_type==='value').length!==1||children.filter(c=>c.input_name==='DO'&&c.input_type==='statement').length>1||children.length>3)ctx.failBlock(id,`invalid ${b.type} schema`);
 const child=children.find(c=>c.input_name==='DO');
 return {event:note?'onMidiNote':'onMidiColumn',music:ctx.expression(ctx.input(id,'midimusic','value')),value:ctx.expression(ctx.input(id,second,'value')),body:child?ctx.statementChain(child.child):[]};
}
module.exports = { reserved, forbiddenInWarp, parseExpression, compileExpression, decompileExpression, parseStatement, compileStatement, decompileStatement, parseEvent, compileEvent, decompileEvent, specs };
