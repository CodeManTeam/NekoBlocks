let aiScore = 0;
onStart(() => {
  aiRunGame();
  aiSetFeatures(5, 20);
  if (aiActorIsDead()) { aiActorDie(); }
  aiMakeDecision();
  aiRecordScoreAndDelete('aiScore');
});
