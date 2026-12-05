onStart(() => {
 appendList('validation-list-a', 5);
 setVar('data-check-0', listIndexOf(listRef('validation-list-a'), 5));
 if (listContains(listRef('validation-list-a'), 5)) { setVar('data-check-1', 1); }
 replaceListItem(listRef('validation-list-a'), 1, 9);
 setVar('data-check-2', listItem('validation-list-a', 1));
 copyList(listRef('validation-list-b'), listRef('validation-list-a'));
 setVar('data-check-3', listItem('validation-list-b', 1));
});
