let count = 0;
onKey('down', '38', () => { count += 1; });
onKey('up', 'any', () => { count = 0; });
onSwipe('left', () => { changeX(5); });
onStart(() => {
  waitUntil(count > 0);
  repeatUntil(count > 10, () => { count += 1; wait(0.1); });
});
