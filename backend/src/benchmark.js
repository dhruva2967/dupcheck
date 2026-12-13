const fs = require('node:fs');
const path = require('node:path');
const BloomFilter = require('./bloomFilter');
const HashSetChecker = require('./hashSetChecker');

const ENTRY_COUNT = 10_000;
const ABSENT_LOOKUPS = 1_000;
const TIMED_LOOKUPS = 100_000;
const FALSE_POSITIVE_TARGET = 0.01;

if (typeof global.gc !== 'function') {
  throw new Error('Run this benchmark with --expose-gc (npm run benchmark does this)');
}

const names = Array.from(
  { length: ENTRY_COUNT },
  (_, index) => `user_${String(index).padStart(6, '0')}`
);
const absentNames = Array.from(
  { length: ABSENT_LOOKUPS },
  (_, index) => `absent_${String(index).padStart(6, '0')}`
);


function measureMemory(Checker, ...constructorArgs) {
  global.gc();

  const before = process.memoryUsage();

  const checker = new Checker(...constructorArgs);

  for (const name of names) {
    checker.add(name);
  }

  global.gc();

  const after = process.memoryUsage();

  const heapBytes = after.heapUsed - before.heapUsed;
  const externalBytes = after.external - before.external;
  const arrayBufferBytes =
    after.arrayBuffers - before.arrayBuffers;

  return {
    checker,
    heapBytes,
    externalBytes,
    arrayBufferBytes,
    totalTrackedBytes: heapBytes + externalBytes
  };
}


function measureLookupTime(checker) {
  let hits = 0;
  const startedAt = process.hrtime.bigint();
  for (let i = 0; i < TIMED_LOOKUPS; i++) {
    if (checker.mightContain(absentNames[i % ABSENT_LOOKUPS])) hits++;
  }
  const elapsedNanoseconds = Number(process.hrtime.bigint() - startedAt);

  return {
    lookups: TIMED_LOOKUPS,
    averageNanoseconds: elapsedNanoseconds / TIMED_LOOKUPS,
    absentNameHits: hits
  };
}

const bloom = measureMemory(BloomFilter, ENTRY_COUNT, FALSE_POSITIVE_TARGET);
const hashSet = measureMemory(HashSetChecker);
const memorySavedBytes =
  hashSet.totalTrackedBytes - bloom.totalTrackedBytes;

const memorySavedPercentage =
  (memorySavedBytes / hashSet.totalTrackedBytes) * 100;
const bloomFalsePositives = absentNames.filter((name) =>
  bloom.checker.mightContain(name)
).length;
const hashSetFalsePositives = absentNames.filter((name) =>
  hashSet.checker.mightContain(name)
).length;

const results = {
  generatedAt: new Date().toISOString(),
  nodeVersion: process.version,
  configuration: {
    entries: ENTRY_COUNT,
    absentLookups: ABSENT_LOOKUPS,
    timedLookups: TIMED_LOOKUPS,
    targetFalsePositiveRate: FALSE_POSITIVE_TARGET
  },
  bloomFilter: {
    bits: bloom.checker.m,
    hashFunctions: bloom.checker.k,
    bitArrayBytes: bloom.checker.bits.byteLength,
    heapBytes: bloom.heapBytes,
    externalBytes: bloom.externalBytes,
    arrayBufferBytes: bloom.arrayBufferBytes,
    totalTrackedBytes: bloom.totalTrackedBytes,
    falsePositives: bloomFalsePositives,
    falsePositiveRate: bloomFalsePositives / ABSENT_LOOKUPS,
    lookup: measureLookupTime(bloom.checker)
  },
  hashSet: {
    heapBytes: hashSet.heapBytes,
    externalBytes: hashSet.externalBytes,
    arrayBufferBytes: hashSet.arrayBufferBytes,
    totalTrackedBytes: hashSet.totalTrackedBytes,
    falsePositives: hashSetFalsePositives,
    falsePositiveRate: hashSetFalsePositives / ABSENT_LOOKUPS,
    lookup: measureLookupTime(hashSet.checker)
  },
  comparison: {
  memorySavedBytes,
  memorySavedPercentage
  }
};

const outputPath = path.join(__dirname, '..', 'benchmark-results.json');
fs.writeFileSync(outputPath, `${JSON.stringify(results, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(results, null, 2)}\n`);
