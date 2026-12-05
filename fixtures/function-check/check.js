// The two concurrent calls should produce 12 or 21, not 11 or 22.
function 并发调用(value) {
  wait(0.4);
  setVar('function-check-0', getVar('function-check-0') * 10 + value);
}
// Descending recursion should append 1, then 2, then 3.
function 递归调用(value) {
  if (value > 0) {
    递归调用(value - 1);
    setVar('function-check-1', getVar('function-check-1') * 10 + value);
  }
}
onStart(() => { 并发调用(1); });
onStart(() => { 并发调用(2); });
onStart(() => { 递归调用(3); });
