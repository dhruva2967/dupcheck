const test = require('node:test');
const assert = require('node:assert/strict');
const BloomFilter = require('../src/bloomFilter');
const HashSetChecker = require('../src/hashSetChecker');

test('Bloom filter uses the expected size for 10,000 entries at 1%', () => {
  const filter = new BloomFilter(10_000, 0.01);

  assert.equal(filter.m, 95_851);
  assert.equal(filter.k, 7);
  assert.equal(filter.bits.byteLength, Math.ceil(95_851 / 8));
});

test('an empty Bloom filter reports names as absent', () => {
  const filter = new BloomFilter(10_000, 0.01);

  assert.equal(filter.mightContain('available_user'), false);
});

test('Bloom filter never misses an added name', () => {
  const filter = new BloomFilter(10_000, 0.01);
  const names = Array.from({ length: 10_000 }, (_, i) => `user_${i}`);

  for (const name of names) filter.add(name);
  for (const name of names) assert.equal(filter.mightContain(name), true);
});

test('adding a Bloom filter name twice does not change its bits', () => {
  const filter = new BloomFilter(100, 0.01);
  filter.add('repeat_user');
  const bitsAfterFirstAdd = filter.bits.slice();

  filter.add('repeat_user');

  assert.deepEqual(filter.bits, bitsAfterFirstAdd);
});

test('Bloom filter false positives stay within the 1% target tolerance', () => {
  const filter = new BloomFilter(10_000, 0.01);
  for (let i = 0; i < 10_000; i++) filter.add(`user_${i}`);

  let falsePositives = 0;
  for (let i = 0; i < 1_000; i++) {
    if (filter.mightContain(`absent_${i}`)) falsePositives++;
  }

  assert.ok(falsePositives <= 30, `observed ${falsePositives} false positives`);
});

test('hash-set checker distinguishes added names from absent names', () => {
  const checker = new HashSetChecker();

  assert.equal(checker.mightContain('taken_user'), false);
  checker.add('taken_user');
  assert.equal(checker.mightContain('taken_user'), true);
  assert.equal(checker.mightContain('another_user'), false);
});

test('Bloom filter rejects invalid sizing parameters', () => {
  for (const n of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => new BloomFilter(n, 0.01), RangeError);
  }
  for (const p of [0, 1, -0.1, 1.1, Number.NaN]) {
    assert.throws(() => new BloomFilter(100, p), RangeError);
  }
});

test('Bloom filter accepts only string items', () => {
  const filter = new BloomFilter(100, 0.01);

  assert.throws(() => filter.add(null), TypeError);
  assert.throws(() => filter.mightContain(42), TypeError);
});
