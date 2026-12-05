// 金色入侵者：出现后限时拦截，漏掉会损失护盾。
onStart(() => {
  disappear();
  setScale(40);
  wait(0.9);
  forever(() => {
    if (equals(任务状态, 1)) {
      命中金 = 1;
      moveTo(random(80, 200), random(-115, 100));
      appear();
      wait(2.0 / 威胁等级);
      if (equals(命中金, 1) && equals(任务状态, 1)) { 护盾 = 护盾 - 1; }
      命中金 = 0;
      disappear();
      wait(0.35);
    }
    else { disappear(); wait(0.2); }
  });
});
onClick(() => {
  if (equals(任务状态, 1) && equals(命中金, 1)) {
    命中金 = 0;
    拦截 += 1;
    disappear();
    playNumberNote(72, 0.1);
  }
});
