class HashSetChecker {
  constructor(n, p) {
    this.set = new Set();
  }

  add(name) {
    this.set.add(name);
  }

  mightContain(name) {
    return this.set.has(name);
  }
}

module.exports = HashSetChecker;
