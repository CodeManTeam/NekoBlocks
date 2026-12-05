function jump() { changeX(10); }
onAIReady(() => {
  aiSetActions('jump', 'auto_player_no_action');
  aiRecordFeaturesForAction('jump');
  aiSetFeatures(1, 2);
  aiMakeDecision();
});
