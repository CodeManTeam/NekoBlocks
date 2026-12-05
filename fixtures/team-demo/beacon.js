// 信标：接收控制台广播，根据共享坐标移动并反馈。
onMessage('布置信标', () => {
  setScale(30);
  moveTo(目标X, 目标Y);
  appear();
});
onMessage('命中', () => {
  playNumberNote(72, 0.2);
  sayFor('say', '收到！准备下一个目标', 0.5);
});
onClick(() => { sayFor('think', '我是信标，等你来捕获！', 2); });

onMessage('三连击', () => { sayFor('say', '三连击！', 1); });
