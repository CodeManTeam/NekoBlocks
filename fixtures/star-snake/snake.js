// 星光贪吃蛇：方向键控制；列表记录轨迹，广播驱动食物与音效。
let 等级 = 1;
let 暂停 = 0;
let 按键锁 = 0;
let 移动间隔 = 0.35;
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
onStart(() => {
  showVar('snake-demo-score');
  showVar('snake-demo-ended');
  showVar('star-snake-level');
  showVar('star-snake-pause');
  等级 = 1;
  暂停 = 0;
  按键锁 = 0;
  移动间隔 = 0.35;
  蛇X = 0;
  蛇Y = 0;
  方向X = 20;
  方向Y = 0;
  得分演示 = 0;
  食物演示X = 100;
  食物演示Y = 0;
  游戏结束 = 0;
  repeat(listLength('snake-demo-xs'), () => { deleteListItem('snake-demo-xs', 1); });
  repeat(listLength('snake-demo-ys'), () => { deleteListItem('snake-demo-ys', 1); });
  setPenColor('#3BCD00');
  setPenSize(8);
  setScale(30);
  clearDrawing();
  penUp();
  moveTo(蛇X, 蛇Y);
  broadcastAndWait('演示显示食物');
  wait(2);
  forever(() => {
    waitUntil(equals(暂停, 0));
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
      if (equals(得分演示, 5)) { 等级 = 2; 移动间隔 = 0.28; broadcast('升级'); }
      if (equals(得分演示, 10)) { 等级 = 3; 移动间隔 = 0.21; broadcast('升级'); }
      if (equals(得分演示, 15)) { 游戏结束 = 2; }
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
    if (equals(游戏结束, 2)) {
      broadcastAndWait('挑战成功');
      stop('1');
    }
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
    wait(移动间隔);
  });
});

// 声音使用数字音符，不依赖外部音频素材。
onMessage('吃到星星', () => { playNumberNote(72, 0.2); });
onMessage('演示游戏结束', () => { playNumberNote(48, 0.5); });
onClick(() => { sayFor('say', '方向键移动，吃星星得分！', 2); });

// 独立采样空格键，并等待松开，避免按住时反复切换。
onStart(() => {
  forever(() => {
    if (keyPressed('32')) {
      if (equals(按键锁, 0)) {
        按键锁 = 1;
        if (equals(暂停, 0)) { 暂停 = 1; }
        else { 暂停 = 0; }
      }
    } else { 按键锁 = 0; }
    wait(0.05);
  });
});
onMessage('升级', () => { playNumberNote(79, 0.3); });
onMessage('挑战成功', () => { sayFor('say', '挑战成功！你收集了15颗果实！', 3); });
