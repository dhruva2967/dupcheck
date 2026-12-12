class HashSetChecker {
  constructor() {
    this.items = new Set();
  }

  add(name) {
    this.items.add(name);
  }

  mightContain(name) {
    return this.items.has(name);
  }
}

module.exports = HashSetChecker;
