// Use only with the isolated test_simple.bcm4 template.
onStart(() => {
  cloneActor('85f1720a-30f1-40f9-8b31-c27ce8814ad1');
});
onCloneStart(() => {
  changeX(100);
});
