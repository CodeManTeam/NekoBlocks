onStart(() => {
  aiScore = aiLabPredict('model1', 1, 2);
  aiScore = aiLabConfidence('model1', 1, 2);
  aiScore = aiLabClassify('model1', '甲类');
  aiLabAddData('model1', '乙类', 3, 4);
});
