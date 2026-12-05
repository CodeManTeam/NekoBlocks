// This example replaces all scripts of the selected entity.
let 演示计数 = 0;
function 增分(amount) {
  得分 += amount;
}
onStart(() => {
  得分 = 0;
  repeat(3, () => {
    增分(1);
    演示计数 += 1;
  });
  if (得分 > 2) {
    penDown();
    moveTo(0, 0);
    goForward(20);
    penUp();
  }
});
onMessage('演示', () => {
  setPenColor('#3BCD00');
  changeX(modulo(10, 3));
});
