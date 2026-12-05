'use strict';
const fs=require('fs'),path=require('path');
const {Midi}=require('@tonejs/midi');
const {compileWorkFile}=require('../../src/project/work-project');
const {applyAssetOperations}=require('../../src/project/project-assets');
const dir=__dirname;
const original=new Midi(fs.readFileSync(path.join(dir,'assets/bach_846.mid')));
// Keep the original tempo map and all instruments in a short, reproducible excerpt.
for(const t of original.tracks) t.notes=t.notes.filter(n=>n.time<22);
const excerpt=Buffer.from(original.toArray()); fs.writeFileSync(path.join(dir,'assets/excerpt.mid'),excerpt);
const all=original.tracks.flatMap(t=>t.notes).sort((a,b)=>a.time-b.time||b.midi-a.midi);
// At most one note per 0.22 s; this keeps the first arrangement approachable.
const chosen=[]; for(const n of all) if(n.time>=0.5 && (!chosen.length || n.time-chosen[chosen.length-1].time>=0.22)) chosen.push(n);
const times=chosen.map(n=>Math.round((n.time+2.5)*1000)/1000), lanes=chosen.map(n=>n.midi%6+1);
const variables=[{name:'得分',value:0,visible:true,position:{x:-440,y:290}},{name:'连击',value:0,visible:true,position:{x:-440,y:245}},{name:'漏击',value:0,visible:true,position:{x:-440,y:200}},...['时间','序号','轨道','目标','最近','距离','高度','按键轨道','锁D','锁F','锁G','锁H','锁J','锁K','起始序','音乐已开始','时钟偏移'].map(name=>({name,value:0})) ,{id:'chart-times',name:'谱面时间',type:'list',value:times},{id:'chart-lanes',name:'谱面轨道',type:'list',value:lanes},{id:'chart-state',name:'谱面状态',type:'list',value:times.map(()=>0)}];
const config={version:1,name:'六键音游 · 巴赫前奏曲',size:{width:960,height:720},variables,scenes:[{name:'演奏',image:'assets/background.png',actors:[{name:'音符与判定',file:'game.kitten.js',image:'assets/blank.png'}]}]};
fs.writeFileSync(path.join(dir,'work.json'),JSON.stringify(config,null,2));
const keys=[['68','锁D',1],['70','锁F',2],['71','锁G',3],['72','锁H',4],['74','锁J',5],['75','锁K',6]];
const keyCode=keys.map(([key,lock,lane])=>`if (keyPressed('${key}')) { if (equals(${lock}, 0)) { ${lock} = 1; 按键轨道 = ${lane}; 判定(); } } else { ${lock} = 0; }`).join('\n');
const src=`// 六键音游：谱面时间由同目录 MIDI 生成；计时单位为秒。\nfunction 判定() {\n  序号 = 起始序; 目标 = 0; 最近 = 0.19;\n  repeat(12, () => {\n    if (序号 <= listLength('chart-times') && equals(listItem('chart-state', 序号), 0) && equals(listItem('chart-lanes', 序号), 按键轨道)) {\n      距离 = listItem('chart-times', 序号) - 时间;\n      if (距离 < 最近 && 距离 > 0 - 最近) { 目标 = 序号; if (距离 < 0) { 最近 = 0 - 距离; } else { 最近 = 距离; } }\n    }\n    序号 += 1;\n  });\n  if (目标 > 0) { deleteListItem('chart-state', 目标); insertList('chart-state', 目标, 1); 得分 += 100; 连击 += 1; }\n}\nonStart(() => {\n  disappear(); clearDrawing(); 得分 = 0; 连击 = 0; 漏击 = 0;\n  ${keys.map(([,lock])=>lock+' = 0;').join(' ')}\n  序号 = 1; repeat(listLength('chart-state'), () => { deleteListItem('chart-state', 序号); insertList('chart-state', 序号, 0); 序号 += 1; });\n  起始序 = 1; 音乐已开始 = 0; 时钟偏移 = 0;\n  timerControl('reset'); timerControl('start');\n  forever(() => {\n    时间 = timerValue() - 时钟偏移;\n    if (equals(音乐已开始, 0) && 时间 >= 2.5) {\n      playMidi('巴赫前奏曲'); 时钟偏移 = timerValue() - 2.5; 音乐已开始 = 1; 时间 = timerValue() - 时钟偏移;\n    }\n    ${keyCode}\n    warp(() => {\n    clearDrawing(); 序号 = 起始序;\n    repeat(12, () => {\n      if (序号 <= listLength('chart-times') && equals(listItem('chart-state', 序号), 0)) {\n        距离 = listItem('chart-times', 序号) - 时间;\n        if (距离 < -0.19) { deleteListItem('chart-state', 序号); insertList('chart-state', 序号, 2); 漏击 += 1; 连击 = 0; }\n        else { if (距离 < 2.5) {\n          轨道 = listItem('chart-lanes', 序号); 高度 = -212 + 距离 * 190;\n          setPenColor('#69DFEB'); setPenSize(14); penUp(); moveTo(-180 + (轨道 - 1) * 72 - 26, 高度); penDown(); moveTo(-180 + (轨道 - 1) * 72 + 26, 高度); penUp();\n        } }\n      }\n      序号 += 1;\n    });\n    repeat(12, () => {\n      if (起始序 <= listLength('chart-times') && listItem('chart-times', 起始序) < 时间 - 0.19) { 起始序 += 1; }\n    });\n    });\n    if (时间 > 25) { clearDrawing(); stop('1'); }\n    wait(0.02);\n  });\n});\n`;
fs.writeFileSync(path.join(dir,'game.kitten.js'),src);
let p=compileWorkFile(path.join(dir,'work.json'));
p=applyAssetOperations(p,[{type:'importMidi',name:'巴赫前奏曲',dataUrl:'data:audio/midi;base64,'+excerpt.toString('base64')}]).project;
const out=process.argv[2]||path.join(dir,'six-key-midi.bcm4'); fs.writeFileSync(out,JSON.stringify(p),{flag:'wx'});
console.log(`Created ${out}; ${times.length} chart notes; ${original.tracks.reduce((n,t)=>n+t.notes.length,0)} MIDI notes`);
