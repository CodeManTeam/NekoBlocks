// Use only with the isolated test_simple.bcm4 template.
let 回答验证 = 0;
onStart(() => {
  ask(joinText('请输入', '数字'));
  回答验证 = answer();
  setCostume('39a85a97-cec7-4924-8835-336b0a5434b0');
});
