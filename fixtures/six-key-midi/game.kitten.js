// 六键音游：谱面时间由同目录 MIDI 生成；计时单位为秒。
function 判定() {
  序号 = 起始序; 目标 = 0; 最近 = 0.19;
  repeat(12, () => {
    if (序号 <= listLength('chart-times') && equals(listItem('chart-state', 序号), 0) && equals(listItem('chart-lanes', 序号), 按键轨道)) {
      距离 = listItem('chart-times', 序号) - 时间;
      if (距离 < 最近 && 距离 > 0 - 最近) { 目标 = 序号; if (距离 < 0) { 最近 = 0 - 距离; } else { 最近 = 距离; } }
    }
    序号 += 1;
  });
  if (目标 > 0) { deleteListItem('chart-state', 目标); insertList('chart-state', 目标, 1); 得分 += 100; 连击 += 1; }
}
onStart(() => {
  disappear(); clearDrawing(); 得分 = 0; 连击 = 0; 漏击 = 0;
  锁D = 0; 锁F = 0; 锁G = 0; 锁H = 0; 锁J = 0; 锁K = 0;
  序号 = 1; repeat(listLength('chart-state'), () => { deleteListItem('chart-state', 序号); insertList('chart-state', 序号, 0); 序号 += 1; });
  起始序 = 1; 音乐已开始 = 0; 时钟偏移 = 0;
  timerControl('reset'); timerControl('start');
  forever(() => {
    时间 = timerValue() - 时钟偏移;
    if (equals(音乐已开始, 0) && 时间 >= 2.5) {
      playMidi('巴赫前奏曲'); 时钟偏移 = timerValue() - 2.5; 音乐已开始 = 1; 时间 = timerValue() - 时钟偏移;
    }
    if (keyPressed('68')) { if (equals(锁D, 0)) { 锁D = 1; 按键轨道 = 1; 判定(); } } else { 锁D = 0; }
if (keyPressed('70')) { if (equals(锁F, 0)) { 锁F = 1; 按键轨道 = 2; 判定(); } } else { 锁F = 0; }
if (keyPressed('71')) { if (equals(锁G, 0)) { 锁G = 1; 按键轨道 = 3; 判定(); } } else { 锁G = 0; }
if (keyPressed('72')) { if (equals(锁H, 0)) { 锁H = 1; 按键轨道 = 4; 判定(); } } else { 锁H = 0; }
if (keyPressed('74')) { if (equals(锁J, 0)) { 锁J = 1; 按键轨道 = 5; 判定(); } } else { 锁J = 0; }
if (keyPressed('75')) { if (equals(锁K, 0)) { 锁K = 1; 按键轨道 = 6; 判定(); } } else { 锁K = 0; }
    warp(() => {
    clearDrawing(); 序号 = 起始序;
    repeat(12, () => {
      if (序号 <= listLength('chart-times') && equals(listItem('chart-state', 序号), 0)) {
        距离 = listItem('chart-times', 序号) - 时间;
        if (距离 < -0.19) { deleteListItem('chart-state', 序号); insertList('chart-state', 序号, 2); 漏击 += 1; 连击 = 0; }
        else { if (距离 < 2.5) {
          轨道 = listItem('chart-lanes', 序号); 高度 = -212 + 距离 * 190;
          setPenColor('#69DFEB'); setPenSize(14); penUp(); moveTo(-180 + (轨道 - 1) * 72 - 26, 高度); penDown(); moveTo(-180 + (轨道 - 1) * 72 + 26, 高度); penUp();
        } }
      }
      序号 += 1;
    });
    repeat(12, () => {
      if (起始序 <= listLength('chart-times') && listItem('chart-times', 起始序) < 时间 - 0.19) { 起始序 += 1; }
    });
    });
    if (时间 > 25) { clearDrawing(); stop('1'); }
    wait(0.02);
  });
});
