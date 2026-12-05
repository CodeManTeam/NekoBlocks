onStart(() => {
  clearEffects();
  flip('0');
  setRotationType('1');
  shake(2);
  bounceAtEdge();
  disposeClone();
  terminateProject();
});
onClick(() => { restartProject(); });
