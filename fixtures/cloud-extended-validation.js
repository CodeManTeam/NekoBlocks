let cloudResult = 0;
onStart(() => {
  cloudResult = cloudItem('test-cloud-list', 1);
  cloudResult = cloudIndexOf('test-cloud-list', 9);
  if (cloudContains('test-cloud-list', 9)) { cloudResult = 1; }
  insertCloudList('test-cloud-list', 2, 1);
  replaceCloudItem('test-cloud-list', 1, 3);
  changeCloud('test-cloud-var', 'increase', 2);
  showCloudVariable('test-cloud-var');
  hideCloudVariable('test-cloud-var');
  if (rankingIs('show')) { cloudResult = 2; }
});
