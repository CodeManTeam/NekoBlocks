// 控制台：负责输入、得分和指挥；信标角色负责移动和响应消息。
let 积分 = 0;
let 目标X = 100;
let 目标Y = 0;
let 指针X = 0;
let 指针Y = 0;
let 操作锁 = 0;
let 回合 = 0;
let 连击 = 0;

function 移动光标() {
  if (keyPressed('37') && 指针X > -200) { 指针X += -10; }
  if (keyPressed('39') && 指针X < 200) { 指针X += 10; }
  if (keyPressed('38') && 指针Y < 120) { 指针Y += 10; }
  if (keyPressed('40') && 指针Y > -120) { 指针Y += -10; }
  moveTo(指针X, 指针Y);
}

onStart(() => {
  积分 = 0; 回合 = 0; 连击 = 0; 操作锁 = 0;
  指针X = 0; 指针Y = 0; 目标X = 100; 目标Y = 0;
  clearList('team-history');
  setScale(30); appear();
  broadcastAndWait('布置信标');
  forever(() => {
    移动光标();
    if (keyPressed('32')) {
      if (equals(操作锁, 0)) {
        操作锁 = 1;
        回合 += 1;
        if (mathUnary('ABS', 指针X - 目标X) < 25 && mathUnary('ABS', 指针Y - 目标Y) < 25) {
          积分 += 1;
          连击 += 1;
          if (equals(连击, 3)) { broadcast('三连击'); }
          appendList('team-history', 1);
          broadcastAndWait('命中');
          目标X = random(-9, 9) * 20;
          目标Y = random(-5, 5) * 20;
          broadcastAndWait('布置信标');
        } else {
          连击 = 0;
          appendList('team-history', 0);
          broadcast('未命中');
        }
      }
    } else { 操作锁 = 0; }
    wait(0.05);
  });
});
onMessage('未命中', () => { sayFor('think', '靠近信标再按空格', 1); });
onClick(() => { sayFor('say', '方向键移动，空格确认', 2); });
