let faceFlag = 0;
onStart(() => {
  captureFace();
  if (faceEmotionIs('happy')) { faceFlag = 1; }
  if (faceShapeIs('round')) { faceFlag = 2; }
  if (faceGenderIs('male')) { faceFlag = 3; }
  if (faceGlassesIs('none')) { faceFlag = 4; }
});
