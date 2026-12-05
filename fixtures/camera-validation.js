let cameraValue = 0;
onStart(() => {
  cameraOn();
  cameraOpacity(50);
  cameraValue = cameraMotion('stage', 'motion');
  cameraValue = cameraMotion('__self', 'direction');
  cameraOff();
});
