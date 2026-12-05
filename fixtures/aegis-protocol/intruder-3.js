// 紫色入侵者：出现后限时拦截，漏掉会损失护盾。
onStart(() => {
  disappear();
  setScale(40);
  wait(1.35);
  forever(() => {
    if (equals(任务状态, 1)) {
      命中紫 = 1;
      moveTo(random(-150, 150), random(-120, 115));
      appear();
      wait(1.8 / 威胁等级);
      if (equals(命中紫, 1) && equals(任务状态, 1)) { 护盾 = 护盾 - 1; }
      命中紫 = 0;
      disappear();
      wait(0.35);
    }
    else { disappear(); wait(0.2); }
  });
});
onClick(() => {
  if (equals(任务状态, 1) && equals(命中紫, 1)) {
    命中紫 = 0;
    拦截 += 1;
    disappear();
    playNumberNote(79, 0.1);
  }
});
