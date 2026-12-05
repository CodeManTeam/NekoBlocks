// AEGIS PROTOCOL: central reactor and mission director.
let 护盾 = 12;
let 拦截 = 0;
let 剩余时间 = 45;
let 威胁等级 = 1;
let 任务状态 = 0;
let 命中红 = 0;
let 命中金 = 0;
let 命中紫 = 0;
onStart(() => {
  护盾 = 12;
  拦截 = 0;
  剩余时间 = 45;
  威胁等级 = 1;
  任务状态 = 1;
  命中红 = 0;
  命中金 = 0;
  命中紫 = 0;
  moveTo(0, 0);
  setScale(65);
  appear();
  broadcast('任务开始');
  repeat(45, () => {
    wait(1);
    if (equals(任务状态, 1)) {
      剩余时间 = 剩余时间 - 1;
      if (剩余时间 < 31) { 威胁等级 = 2; }
      if (剩余时间 < 16) { 威胁等级 = 3; }
      if (护盾 < 1) { 任务状态 = 2; broadcast('防线失守'); }
      if (equals(剩余时间, 0) && 护盾 > 0) { 任务状态 = 3; broadcast('任务完成'); }
    }
  });
});
onMessage('防线失守', () => { playNumberNote(42, 0.5); sayFor('say', '防线失守！点击停止再开始重试。', 4); });
onMessage('任务完成', () => { playNumberNote(76, 0.25); playNumberNote(84, 0.5); sayFor('say', '任务完成！反应堆安全。', 4); });
onClick(() => { sayFor('think', '点击周围的入侵者，不要让它们突破防线。', 2); });

onMessage('任务开始', () => { sayFor('say', '拦截入侵者，守住反应堆 45 秒！', 2); });
