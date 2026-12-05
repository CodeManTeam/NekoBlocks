// 红色入侵者：出现后限时拦截，漏掉会损失护盾。
onStart(() => {
  disappear();
  setScale(40);
  wait(0.45);
  forever(() => {
    if (equals(任务状态, 1)) {
      命中红 = 1;
      moveTo(random(-200, -80), random(-115, 100));
      appear();
      wait(2.4 / 威胁等级);
      if (equals(命中红, 1) && equals(任务状态, 1)) { 护盾 = 护盾 - 1; }
      命中红 = 0;
      disappear();
      wait(0.35);
    }
    else { disappear(); wait(0.2); }
  });
});
onClick(() => {
  if (equals(任务状态, 1) && equals(命中红, 1)) {
    命中红 = 0;
    拦截 += 1;
    disappear();
    playNumberNote(67, 0.1);
  }
});
