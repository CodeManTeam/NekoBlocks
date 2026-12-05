let sensorValue = 0;
onStart(() => {
  timerControl('start'); timerVisibility('show'); voiceDetection('open');
  sensorValue = stageInfo('width'); sensorValue = stageInfo('height'); sensorValue = timerValue(); sensorValue = voiceVolume(); sensorValue = deviceOrientation('X'); sensorValue = userId();
  if (atBoundary('1')) { sensorValue = 1; }
  if (isRunningDevice('computer')) { sensorValue = 2; }
  timerControl('stop'); timerControl('reset'); timerVisibility('hide'); voiceDetection('close');
});
