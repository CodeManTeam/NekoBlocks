let input = 0;
let byte = 0;
let bits = 0;
let result = 0;
let started = 0;
let index = 0;

onStart(() => {
  Done = 0; Phase = 1; BaselineSum = 0; LookupSum = 0;
  BaselineSeconds = 0; LookupSeconds = 0;
  timerControl('reset'); timerControl('start');
  started = timerValue();
  index = 0;
  repeat(256, () => {
    warp(() => {
      repeat(32, () => {
        input = (index * 17 + 23) % 256;
        byte = input; bits = 0;
        repeat(8, () => {
          bits += byte % 2;
          byte = (byte - byte % 2) / 2;
        });
        result = 0;
        if (equals(bits % 2, 0)) { result = 1; }
        BaselineSum += result;
        index += 1;
      });
    });
  });
  BaselineSeconds = timerValue() - started;
  Phase = 2; index = 0;
  started = timerValue();
  repeat(256, () => {
    warp(() => {
      repeat(32, () => {
        input = (index * 17 + 23) % 256;
        result = evenParity8(input);
        LookupSum += result;
        index += 1;
      });
    });
  });
  LookupSeconds = timerValue() - started;
  Phase = 3; Done = 1;
});
