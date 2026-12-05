onStart(() => {
  showVar('aiScore');
  aiScore = aiLabClassify('model1', '甲类');
});
