let word = 0;
let original = 0;
let count = 0;
let expected = 0;
let actual = 0;

onStart(() => {
  Done = 0; Cases = 0; Errors = 0; FirstWord = 0;
  repeat(1024, () => {
    warp(() => {
      word = (Cases * 257 + 170) % 65536;
      original = word % 256; count = 0;
      repeat(8, () => {
        count += original % 2;
        original = (original - original % 2) / 2;
      });
      expected = 0;
      if (equals(count % 2, 0)) { expected = 1; }
      actual = evenParity8(word % 256);
      if (!equals(actual, expected)) {
        if (equals(Errors, 0)) { FirstWord = word; }
        Errors += 1;
      }
      Cases += 1;
    });
  });
  Done = 1;
});
