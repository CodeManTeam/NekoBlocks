// Use only with the isolated test_simple.bcm4 template.
let 键盘验证 = 0;
onStart(() => {
  键盘验证 = 0;
  forever(() => {
    if (keyPressed('87')) {
      键盘验证 += 1;
      changeX(5);
      wait(0.2);
    }
  });
});
