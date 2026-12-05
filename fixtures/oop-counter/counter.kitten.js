class Counter {
  constructor(value) { this.value = value; this.value++; }
  adjust() {
    if (this.value > 0 && this.value < 20) {
      ++this.value;
      this.value--;
      changeX(this.value);
    } else {
      changeY(this.value);
    }
  }
}
let result = 0;
onStart(() => {
  const initial = 10;
  let first = new Counter(initial);
  let alias = first;
  let second = new Counter(initial);
  alias.adjust();
  first.value++;
  --second.value;
  result = first.value * 100 + second.value;
});
onClick(() => { result += 1; });
