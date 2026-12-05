// The snake broadcasts a new position after eating.
onMessage('演示显示食物', () => {
  setScale(30);
  moveTo(食物演示X, 食物演示Y);
  appear();
});
onMessage('演示游戏结束', () => {
  disappear();
});

onClick(() => { sayFor('think', '收集能量，每 5 分提升航速！', 2); });
