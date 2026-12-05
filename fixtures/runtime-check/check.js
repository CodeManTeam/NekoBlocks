// Run on an isolated test_simple copy. Watch the five displayed variables.
onStart(() => {
  showVar('check-0');
  showVar('check-1');
  showVar('check-2');
  showVar('check-3');
  showVar('check-4');
  clearList('check-list');
  setVar('check-0', listLength('check-list'));
  appendList('check-list', 33);
  setVar('check-1', listItem('check-list', 1));
  setVar('check-2', random(1, 3));
  if (equals(1, 1)) { stop('1'); }
  setVar('check-4', 123);
});
onStart(() => {
  wait(1);
  setVar('check-3', 99);
});
