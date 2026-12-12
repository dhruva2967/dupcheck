# dupcheck
A username availability checker that uses a Bloom filter to save memory and skip unnecessary database lookups, benchmarked against a naive hash set.

## Member A: checkers and benchmark

The backend contains two in-memory checkers:

- `BloomFilter` uses a fixed bit array and double hashing. For a capacity of
  10,000 names and a 1% target false-positive probability, it allocates 95,851
  bits (about 12 KB) and uses 7 hash positions per name. It has no false
  negatives, but may report that an absent name is possibly present. It does not
  support deletion.
- `HashSetChecker` stores each complete name in a JavaScript `Set`; its checks
  have no false positives, but memory usage grows with the names stored.

Both expose `add(name)` and `mightContain(name)`. The Bloom filter's expected
bit count is `ceil(-n * ln(p) / (ln(2)^2))`; its hash count is
`max(1, round((m / n) * ln(2)))`.

From the `backend` directory, run the tests and benchmark:

```sh
npm test
npm run benchmark
```

The benchmark uses the same deterministic set of 10,000 names and 1,000
disjoint absent names for both checkers. It records forced-GC heap deltas,
Bloom filter bit-array size, observed false-positive rates, and average time
over 100,000 absent-name checks. Results are printed and saved to
`backend/benchmark-results.json`; memory and timing measurements depend on the
Node.js version and machine, so rerun the benchmark to refresh them. The filter
is designed to reduce memory use, not to beat the hash set's lookup speed.
