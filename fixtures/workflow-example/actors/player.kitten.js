class Counter {
  value = 0;
  add(n) { this.value += n; }
  get() { return this.value; }
}
let score = 0;
onStart(() => {
  let first = new Counter();
  let alias = first;
  first.add(3);
  alias.add(2);
  score = first.get();
});
