let listResult = 0;
onStart(() => {
  appendList('snake-demo-xs', 5);
  listResult = listIndexOf(listRef('snake-demo-xs'), 5);
  if (listContains(listRef('snake-demo-xs'), 5)) { listResult = 1; }
  replaceListItem(listRef('snake-demo-xs'), 1, 9);
  copyList(listRef('snake-demo-ys'), listRef('snake-demo-xs'));
  showList(listRef('snake-demo-xs'));
  hideList(listRef('snake-demo-ys'));
});
