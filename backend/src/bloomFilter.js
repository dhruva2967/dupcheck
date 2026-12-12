const crypto = require('node:crypto');

class BloomFilter {
  constructor(n, p) {
    if (!Number.isSafeInteger(n) || n <= 0) {
      throw new RangeError('Expected capacity must be a positive safe integer');
    }
    if (typeof p !== 'number' || !Number.isFinite(p) || p <= 0 || p >= 1) {
      throw new RangeError('False-positive probability must be between 0 and 1');
    }

    this.m = Math.ceil((-n * Math.log(p)) / Math.LN2 ** 2);
    if (!Number.isSafeInteger(this.m)) {
      throw new RangeError('Calculated Bloom filter size is too large');
    }
    this.k = Math.max(1, Math.round((this.m / n) * Math.LN2));
    this.bits = new Uint8Array(Math.ceil(this.m / 8));
  }

  positions(name) {
    if (typeof name !== 'string') {
      throw new TypeError('Bloom filter items must be strings');
    }

    const digest = crypto.createHash('sha256').update(name).digest();
    const modulus = BigInt(this.m);
    const first = digest.readBigUInt64BE(0);
    const step = digest.readBigUInt64BE(8) || 1n;
    let position = first % modulus;

    return Array.from({ length: this.k }, () => {
      const current = Number(position);
      position = (position + step) % modulus;
      return current;
    });
  }

  add(name) {
    for (const position of this.positions(name)) {
      this.bits[Math.floor(position / 8)] |= 1 << (position % 8);
    }
  }

  mightContain(name) {
    return this.positions(name).every(
      (position) => this.bits[Math.floor(position / 8)] & (1 << (position % 8))
    );
  }
}

module.exports = BloomFilter;
