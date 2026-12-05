class Counter {
  value = 1;
  constructor(n) { this.value += n; }
  add(n) { this.value += n; }
  get() { return this.value * 2 + 1; }
}
let firstResult = 0;
let aliasResult = 0;
let secondResult = 0;
onStart(() => {
  let first = new Counter(2);
  let alias = first;
  let second = new Counter(9);
  firstResult = alias.get();
  alias.add(4);
  aliasResult = first.get();
  secondResult = first.get() + alias.get() * 2 + second.get();
});
