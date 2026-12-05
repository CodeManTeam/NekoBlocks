let resultAge = 0;
onStart(() => {
  captureFace();
  resultAge = faceAge();
  ask(joinText(faceEmotion(), faceShape()));
});
