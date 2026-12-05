onStart(() => {
  aiInitModel('sample-model-id', 2, 2, 4, 3);
  mlSetLayers('sample-model-id', 2, 3);
  mlPredict('sample-model-id', 1, 2);
  aiScore = mlResult();
  aiScore = mlProbability();
});
