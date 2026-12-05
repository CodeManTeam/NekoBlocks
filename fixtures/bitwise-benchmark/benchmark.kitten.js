let left = 0;
let right = 0;
let mask = 0;
let result = 0;
let started = 0;

onStart(() => {
  baselineSum = 0;
  tableSum = 0;
  benchmarkDone = 0;
  timerControl('reset');
  timerControl('start');
  started = timerValue();
  repeat(128, () => {
    warp(() => {
      repeat(32, () => {
        left = 173;
        right = 91;
        mask = 1;
        result = 0;
        repeat(8, () => {
          if (equals(left % 2, 1) && equals(right % 2, 1)) { result += mask; }
          left = (left - left % 2) / 2;
          right = (right - right % 2) / 2;
          mask *= 2;
        });
        baselineSum += result;
      });
    });
  });
  baselineSeconds = timerValue() - started;
  started = timerValue();
  repeat(128, () => {
    warp(() => {
      repeat(32, () => {
        left = 173;
        right = 91;
        tableSum += bitAnd8(left, right);
      });
    });
  });
  tableSeconds = timerValue() - started;
  benchmarkDone = 1;
});
