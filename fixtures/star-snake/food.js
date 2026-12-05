// The snake broadcasts a new position after eating.
onMessage('演示显示食物', () => {
  setScale(30);
  moveTo(食物演示X, 食物演示Y);
  appear();
});
onMessage('演示游戏结束', () => {
  disappear();
});

onClick(() => { sayFor('think', '吃到我就能长大！', 2); });

onMessage('挑战成功', () => { disappear(); });
