onStart(() => {
  mlTrain('sample-model-id');
  aiUseModelSupervised('sample-model-id');
  aiUseModelUnsupervised('sample-model-id', '20');
  aiTrainAndRestart('sample-model-id', 'evolution');
});
