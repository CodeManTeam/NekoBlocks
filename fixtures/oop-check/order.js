class Example {
  x = 2;
  y = this.x + 3;
  constructor(n) { this.x += n; this.y += this.x; }
  getX() { return this.x; }
  getY() { return this.y; }
}
let firstResult = 0;
let aliasResult = 0;
let secondResult = 0;
onStart(() => {
  let first = new Example(4);
  let alias = first;
  let second = new Example(10);
  firstResult = first.getX();
  aliasResult = alias.getY();
  secondResult = second.getX();
});
