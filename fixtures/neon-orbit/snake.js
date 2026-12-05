// NEON ORBIT：驾驶飞船收集能量，轨迹逐渐变长。
let 蛇X = 0;
let 蛇Y = 0;
let 方向X = 20;
let 方向Y = 0;
let 得分演示 = 0;
let 画序 = 1;
let 食物演示X = 100;
let 食物演示Y = 0;
let 检查序 = 2;
let 游戏结束 = 0;
let 本帧转向 = 0;
let 找到食物位置 = 0;
let 食物位置占用 = 0;
let 搜索序 = 1;
let 航行间隔 = 0.35;
onStart(() => {
  showVar('snake-demo-score');
  showVar('snake-demo-ended');
  蛇X = 0;
  蛇Y = 0;
  方向X = 20;
  方向Y = 0;
  得分演示 = 0;
  食物演示X = 100;
  食物演示Y = 0;
  游戏结束 = 0;
  航行间隔 = 0.35;
  repeat(listLength('snake-demo-xs'), () => { deleteListItem('snake-demo-xs', 1); });
  repeat(listLength('snake-demo-ys'), () => { deleteListItem('snake-demo-ys', 1); });
  setPenColor('#28DDF2');
  setPenSize(8);
  setScale(30);
  clearDrawing();
  penUp();
  moveTo(蛇X, 蛇Y);
  broadcastAndWait('演示显示食物');
  wait(2);
  forever(() => {
    本帧转向 = 0;
    if (equals(本帧转向, 0) && keyPressed('37') && 方向X < 1) { 方向X = -20; 方向Y = 0; 本帧转向 = 1; }
    if (equals(本帧转向, 0) && keyPressed('39') && 方向X > -1) { 方向X = 20; 方向Y = 0; 本帧转向 = 1; }
    if (equals(本帧转向, 0) && keyPressed('38') && 方向Y > -1) { 方向X = 0; 方向Y = 20; 本帧转向 = 1; }
    if (equals(本帧转向, 0) && keyPressed('40') && 方向Y < 1) { 方向X = 0; 方向Y = -20; 本帧转向 = 1; }
    蛇X += 方向X;
    蛇Y += 方向Y;
    insertList('snake-demo-xs', 1, 蛇X);
    insertList('snake-demo-ys', 1, 蛇Y);
    if (equals(蛇X, 食物演示X) && equals(蛇Y, 食物演示Y)) {
      得分演示 += 1;
      broadcast('吃到星星');
      if (equals(modulo(得分演示, 5), 0)) {
        broadcast('航行升级');
        if (航行间隔 > 0.16) { 航行间隔 = 航行间隔 - 0.03; }
      }
      食物演示X = random(-10, 10) * 20;
      食物演示Y = random(-6, 6) * 20;
      找到食物位置 = 0;
      repeat(273, () => {
        if (equals(找到食物位置, 0)) {
          食物位置占用 = 0;
          搜索序 = 1;
          repeat(listLength('snake-demo-xs'), () => {
            if (equals(食物演示X, listItem('snake-demo-xs', 搜索序)) && equals(食物演示Y, listItem('snake-demo-ys', 搜索序))) { 食物位置占用 = 1; }
            搜索序 += 1;
          });
          if (equals(食物位置占用, 0)) { 找到食物位置 = 1; }
          else {
            食物演示X += 20;
            if (食物演示X > 200) {
              食物演示X = -200;
              食物演示Y += 20;
              if (食物演示Y > 120) { 食物演示Y = -120; }
            }
          }
        }
      });
      if (equals(找到食物位置, 1)) { broadcastAndWait('演示显示食物'); }
      else { 游戏结束 = 1; }
    }
    if (listLength('snake-demo-xs') > 得分演示 + 3) {
      deleteListItem('snake-demo-xs', listLength('snake-demo-xs'));
      deleteListItem('snake-demo-ys', listLength('snake-demo-ys'));
    }
    if (蛇X > 220 || 蛇X < -220 || 蛇Y > 140 || 蛇Y < -140) { 游戏结束 = 1; }
    检查序 = 2;
    repeat(listLength('snake-demo-xs') - 1, () => {
      if (equals(蛇X, listItem('snake-demo-xs', 检查序)) && equals(蛇Y, listItem('snake-demo-ys', 检查序))) { 游戏结束 = 1; }
      检查序 += 1;
    });
    if (equals(游戏结束, 1)) {
      broadcastAndWait('演示游戏结束');
      stop('1');
    }
    clearDrawing();
    penUp();
    moveTo(listItem('snake-demo-xs', 1), listItem('snake-demo-ys', 1));
    penDown();
    画序 = 1;
    repeat(listLength('snake-demo-xs'), () => {
      moveTo(listItem('snake-demo-xs', 画序), listItem('snake-demo-ys', 画序));
      画序 += 1;
    });
    penUp();
    moveTo(蛇X, 蛇Y);
    wait(航行间隔);
  });
});

// 声音使用数字音符，不依赖外部音频素材。
onMessage('吃到星星', () => { playNumberNote(72, 0.2); });
onMessage('演示游戏结束', () => { playNumberNote(48, 0.5); });
onMessage('航行升级', () => { playNumberNote(84, 0.2); sayFor('say', '能量升级！航速提升！', 1); });
onClick(() => { sayFor('say', '方向键驾驶，收集能量，避开轨迹！', 2); });

