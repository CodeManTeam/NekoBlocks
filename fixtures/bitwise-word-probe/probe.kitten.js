let a = 0;
let b = 0;
let aLow = 0;
let aHigh = 0;
let bLow = 0;
let bHigh = 0;
let actualAnd = 0;
let actualOr = 0;
let actualXor = 0;
let expectedAnd = 0;
let expectedOr = 0;
let expectedXor = 0;
let left = 0;
let right = 0;
let mask = 0;
let mismatch = 0;

onStart(() => {
  Done = 0; Cases = 0; Errors = 0;
  FirstA = 0; FirstB = 0; FirstOperation = 0;
  repeat(256, () => {
    warp(() => {
      a = (Cases * 257 + 170) % 65536;
      b = (Cases * 509 + 21845) % 65536;
      aLow = a % 256; aHigh = (a - aLow) / 256;
      bLow = b % 256; bHigh = (b - bLow) / 256;
      actualAnd = bitAnd8(aLow, bLow) + bitAnd8(aHigh, bHigh) * 256;
      actualOr = bitOr8(aLow, bLow) + bitOr8(aHigh, bHigh) * 256;
      actualXor = bitXor8(aLow, bLow) + bitXor8(aHigh, bHigh) * 256;
      expectedAnd = 0; expectedOr = 0; expectedXor = 0;
      left = a; right = b; mask = 1;
      repeat(16, () => {
        if (equals(left % 2, 1) && equals(right % 2, 1)) { expectedAnd += mask; }
        if (equals(left % 2, 1) || equals(right % 2, 1)) { expectedOr += mask; }
        if (!equals(left % 2, right % 2)) { expectedXor += mask; }
        left = (left - left % 2) / 2;
        right = (right - right % 2) / 2;
        mask *= 2;
      });
      mismatch = 0;
      if (!equals(actualAnd, expectedAnd)) { mismatch = 1; }
      if (!equals(actualOr, expectedOr)) { mismatch = 2; }
      if (!equals(actualXor, expectedXor)) { mismatch = 3; }
      if (mismatch > 0) {
        if (equals(Errors, 0)) { FirstA = a; FirstB = b; FirstOperation = mismatch; }
        Errors += 1;
      }
      Cases += 1;
    });
  });
  Done = 1;
});
