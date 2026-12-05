onStart(() => { appear(); moveTo(0, 0); 菜单 = 1; repeatUntil(equals(菜单, 0), () => { setScale(100); repeat(8, () => { changeScale('increase', 0.5); wait(0.05); }); repeat(8, () => { changeScale('decrease', 0.5); wait(0.05); }); }); });
onMessage('开始演奏', () => { disappear(); });
