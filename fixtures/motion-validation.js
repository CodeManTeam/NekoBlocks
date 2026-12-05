onStart(() => {
  setCoordinate('x', 20);
  glideTo(1, 2, 3);
  glideCoordinate('y', 'decrease', 2, 40);
  setDraggable('1');
  fadeVisibility('show', 2);
  changeEffect('3', 'increase', 5);
});
