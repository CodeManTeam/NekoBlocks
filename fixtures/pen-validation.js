onStart(() => {
  stampImage();
  beginPenPath();
  closePenPath();
  setPenPath('start_point');
  setPenLayer('above');
  changePenSize('increase', 2);
  setPenProperty('hue', 20);
  changePenProperty('alpha', 'decrease', 5);
});
