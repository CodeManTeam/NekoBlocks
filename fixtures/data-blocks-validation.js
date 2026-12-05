let dataResult = 0;
onStart(() => {
  dataResult = mathUnary('ROOT', 9);
  dataResult = mathRound('ROUNDUP', 2.2);
  if (numberIs('EVEN', 2)) { dataResult = 1; }
  if (isDivisible(10, 2)) { dataResult = 2; }
  dataResult = textLength('abc');
  if (textContains('abc', 'b')) { dataResult = 3; }
  dataResult = calculateText('1+2');
  dataResult = convertType('number', '42');
  dataResult = splitText('a,b', ',');
  dataResult = selectText('abc', 1, 2);
});
