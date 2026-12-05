onStart(() => {
 appendList('validation-local-list', 5);
 if (listContains(listRef('validation-local-list'), 5)) { showList(listRef('validation-local-list')); }
 replaceListItem(listRef('validation-local-list'), 1, 9);
});
