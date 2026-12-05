// 1 = tap, 2 = hold, 3 = flick (lane + up).
function 判定音符() {
 序号 = 起始序; 目标 = 0; 最近 = 0.19;
 repeat(12, () => {
  if (序号 <= listLength('ct') && equals(listItem('cs', 序号), 0) && equals(listItem('cl', 序号), 按键轨道)) {
   距离 = listItem('ct', 序号) - 时间;
   if (距离 < 最近 && 距离 > 0 - 最近) { 目标 = 序号; if (距离 < 0) { 最近 = 0 - 距离; } else { 最近 = 距离; } }
  }
  序号 += 1;
 });
 if (目标 > 0) {
  类型 = listItem('ck', 目标);
  if (equals(类型, 3) && boolNot(keyPressed('38'))) { 判定 = 'FLICK: UP + KEY'; }
  else {
   if (equals(类型, 2)) { replaceListItem(listRef('cs'), 目标, 3); 判定 = 'HOLD'; }
   else { replaceListItem(listRef('cs'), 目标, 1); 得分 += 100; 连击 += 1; if (最近 < 0.08) { 判定 = 'PERFECT'; } else { 判定 = 'GREAT'; } }
  }
 }
}
onStart(() => {
 disappear(); clearDrawing(); 得分 = 0; 连击 = 0; 漏击 = 0; 判定 = 'SPACE TO START';
 waitUntil(keyPressed('32')); 菜单 = 0; broadcast('开始演奏');
 判定 = 'READY'; 锁D = 0; 闪D = 0; 锁F = 0; 闪F = 0; 锁G = 0; 闪G = 0; 锁H = 0; 闪H = 0; 锁J = 0; 闪J = 0; 锁K = 0; 闪K = 0;
 warp(() => { 序号 = 1; repeat(listLength('cs'), () => { replaceListItem(listRef('cs'), 序号, 0); 序号 += 1; }); });
 起始序 = 1; 音乐已开始 = 0; 时钟偏移 = 0; timerControl('reset'); timerControl('start');
 forever(() => {
  时间 = timerValue() - 时钟偏移;
  if (equals(音乐已开始, 0) && 时间 >= 2.5) { playMidi('巴赫前奏曲'); 时钟偏移 = timerValue() - 2.5; 音乐已开始 = 1; 时间 = timerValue() - 时钟偏移; }
  if (keyPressed('68')) { replaceListItem(listRef('held'), 1, 1); if (equals(锁D, 0)) { 锁D = 1; 闪D = 时间 + 0.22; 按键轨道 = 1; 判定 = 'TAP'; 判定音符(); } } else { 锁D = 0; replaceListItem(listRef('held'), 1, 0); }
if (keyPressed('70')) { replaceListItem(listRef('held'), 2, 1); if (equals(锁F, 0)) { 锁F = 1; 闪F = 时间 + 0.22; 按键轨道 = 2; 判定 = 'TAP'; 判定音符(); } } else { 锁F = 0; replaceListItem(listRef('held'), 2, 0); }
if (keyPressed('71')) { replaceListItem(listRef('held'), 3, 1); if (equals(锁G, 0)) { 锁G = 1; 闪G = 时间 + 0.22; 按键轨道 = 3; 判定 = 'TAP'; 判定音符(); } } else { 锁G = 0; replaceListItem(listRef('held'), 3, 0); }
if (keyPressed('72')) { replaceListItem(listRef('held'), 4, 1); if (equals(锁H, 0)) { 锁H = 1; 闪H = 时间 + 0.22; 按键轨道 = 4; 判定 = 'TAP'; 判定音符(); } } else { 锁H = 0; replaceListItem(listRef('held'), 4, 0); }
if (keyPressed('74')) { replaceListItem(listRef('held'), 5, 1); if (equals(锁J, 0)) { 锁J = 1; 闪J = 时间 + 0.22; 按键轨道 = 5; 判定 = 'TAP'; 判定音符(); } } else { 锁J = 0; replaceListItem(listRef('held'), 5, 0); }
if (keyPressed('75')) { replaceListItem(listRef('held'), 6, 1); if (equals(锁K, 0)) { 锁K = 1; 闪K = 时间 + 0.22; 按键轨道 = 6; 判定 = 'TAP'; 判定音符(); } } else { 锁K = 0; replaceListItem(listRef('held'), 6, 0); }
  warp(() => {
   clearDrawing(); if (闪D > 时间) { setPenColor('#FFF0AB'); setPenSize(24); penUp(); moveTo(-206, -212); penDown(); moveTo(-154, -212); penUp(); }
if (闪F > 时间) { setPenColor('#FFF0AB'); setPenSize(24); penUp(); moveTo(-134, -212); penDown(); moveTo(-82, -212); penUp(); }
if (闪G > 时间) { setPenColor('#FFF0AB'); setPenSize(24); penUp(); moveTo(-62, -212); penDown(); moveTo(-10, -212); penUp(); }
if (闪H > 时间) { setPenColor('#FFF0AB'); setPenSize(24); penUp(); moveTo(10, -212); penDown(); moveTo(62, -212); penUp(); }
if (闪J > 时间) { setPenColor('#FFF0AB'); setPenSize(24); penUp(); moveTo(82, -212); penDown(); moveTo(134, -212); penUp(); }
if (闪K > 时间) { setPenColor('#FFF0AB'); setPenSize(24); penUp(); moveTo(154, -212); penDown(); moveTo(206, -212); penUp(); }
   序号 = 起始序;
   repeat(12, () => {
    if (序号 <= listLength('ct')) {
     类型 = listItem('ck', 序号); 距离 = listItem('ct', 序号) - 时间; 轨道 = listItem('cl', 序号); 长度 = listItem('cd', 序号);
     if (equals(listItem('cs', 序号), 3)) {
      if (时间 >= listItem('ct', 序号) + 长度 - 0.12) { replaceListItem(listRef('cs'), 序号, 1); 得分 += 200; 连击 += 1; 判定 = 'HOLD OK'; }
      else { if (equals(listItem('held', 轨道), 0)) { replaceListItem(listRef('cs'), 序号, 2); 漏击 += 1; 连击 = 0; 判定 = 'HOLD BREAK'; } }
     }
     if (equals(listItem('cs', 序号), 0) || equals(listItem('cs', 序号), 3)) {
      if (equals(listItem('cs', 序号), 0) && 距离 < -0.19) { replaceListItem(listRef('cs'), 序号, 2); 漏击 += 1; 连击 = 0; 判定 = 'MISS'; }
      else { if (距离 < 2.5) {
       高度 = -212 + 距离 * 190;
       if (equals(类型, 2)) { setPenColor('#8B7DFF'); setPenSize(13); penUp(); moveTo(-180 + (轨道 - 1) * 72, 高度); penDown(); moveTo(-180 + (轨道 - 1) * 72, 高度 + 长度 * 190); penUp(); }
       if (equals(类型, 3)) { setPenColor('#FF83B9'); } else { if (equals(类型, 2)) { setPenColor('#B69CFF'); } else { setPenColor('#69DFEB'); } }
       setPenSize(14); penUp(); moveTo(-180 + (轨道 - 1) * 72 - 26, 高度); penDown(); moveTo(-180 + (轨道 - 1) * 72 + 26, 高度); penUp();
      } }
     }
    }
    序号 += 1;
   });
   repeat(12, () => { if (起始序 <= listLength('ct') && listItem('ct', 起始序) + listItem('cd', 起始序) < 时间 - 0.19) { 起始序 += 1; } });
  });
  if (时间 > 25) { clearDrawing(); 判定 = 'FINISH'; stop('1'); }
  wait(0.02);
 });
});
