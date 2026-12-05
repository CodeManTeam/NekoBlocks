class Counter {
  value = 0;
  constructor(initial) { this.value = initial; }
  add(amount) { this.value += amount; }
}

let firstResult = 0;
let aliasResult = 0;
let secondResult = 0;
onStart(() => {
  let first = new Counter(0);
  let alias = first;
  let second = new Counter(0);
  first.add(3);
  alias.add(2);
  second.add(10);
  firstResult = first.value;
  aliasResult = alias.value;
  secondResult = second.value;
});
