const fs = require('node:fs');
const path = require('node:path');
const BloomFilter = require('./bloomFilter');
const HashSetChecker = require('./hashSetChecker');

const ENTRY_SCALES = [10_000, 100_000, 1_000_000];
const ABSENT_LOOKUPS = 1_000;
const WARMUP_LOOKUPS = 10_000;
const TIMED_LOOKUPS = 100_000;
const FALSE_POSITIVE_TARGET = 0.01;

if (typeof global.gc !== 'function') {
  throw new Error('Run this benchmark with --expose-gc (npm run benchmark does this)');
}

function makeUsername(index) {
  return `user_${String(index).padStart(7, '0')}`;
}

const absentNames = Array.from(
  { length: ABSENT_LOOKUPS },
  (_, index) => `absent_${String(index).padStart(7, '0')}`
);

function measureBloomFilter(entryCount) {
  global.gc();

  const bloom = new BloomFilter(entryCount, FALSE_POSITIVE_TARGET);
  for (let i = 0; i < entryCount; i++) {
    bloom.add(makeUsername(i));
  }

  return bloom;
}

function measureHashSetHeap(entryCount) {
  global.gc();
  const before = process.memoryUsage();

  const hashSet = new HashSetChecker();
  for (let i = 0; i < entryCount; i++) {
    hashSet.add(makeUsername(i));
  }

  global.gc();
  const after = process.memoryUsage();

  return {
    hashSet,
    heapBytes: Math.max(0, after.heapUsed - before.heapUsed)
  };
}

function verifyZeroFalseNegatives(checker, entryCount, label) {
  let falseNegatives = 0;
  for (let i = 0; i < entryCount; i++) {
    if (!checker.mightContain(makeUsername(i))) {
      falseNegatives++;
    }
  }

  if (falseNegatives > 0) {
    throw new Error(`${label} had ${falseNegatives} false negatives at ${entryCount} entries`);
  }

  return falseNegatives;
}

function countFalsePositives(checker) {
  let falsePositives = 0;
  for (const name of absentNames) {
    if (checker.mightContain(name)) {
      falsePositives++;
    }
  }
  return falsePositives;
}

function measureLookupTime(checker) {
  // Warm up V8 before timing.
  let warmupHits = 0;
  for (let i = 0; i < WARMUP_LOOKUPS; i++) {
    if (checker.mightContain(absentNames[i % ABSENT_LOOKUPS])) {
      warmupHits++;
    }
  }

  let hits = 0;
  const startedAt = process.hrtime.bigint();
  for (let i = 0; i < TIMED_LOOKUPS; i++) {
    if (checker.mightContain(absentNames[i % ABSENT_LOOKUPS])) {
      hits++;
    }
  }
  const elapsedNanoseconds = Number(process.hrtime.bigint() - startedAt);

  return {
    lookups: TIMED_LOOKUPS,
    averageNanoseconds: elapsedNanoseconds / TIMED_LOOKUPS,
    absentNameHits: hits,
    warmupHits
  };
}

function runScaleBenchmark(entryCount) {
  let bloom = measureBloomFilter(entryCount);
  const bloomFalseNegatives = verifyZeroFalseNegatives(bloom, entryCount, 'BloomFilter');
  const bloomFalsePositives = countFalsePositives(bloom);
  const bloomLookup = measureLookupTime(bloom);
  const bloomMetrics = {
    bits: bloom.m,
    hashFunctions: bloom.k,
    bitArrayBytes: bloom.bits.byteLength,
    falsePositives: bloomFalsePositives,
    falsePositiveRate: bloomFalsePositives / ABSENT_LOOKUPS,
    falseNegatives: bloomFalseNegatives,
    lookup: {
      lookups: bloomLookup.lookups,
      averageNanoseconds: bloomLookup.averageNanoseconds,
      absentNameHits: bloomLookup.absentNameHits
    }
  };
  bloom = null;
  global.gc();

  let { hashSet, heapBytes: hashSetHeapBytes } = measureHashSetHeap(entryCount);
  const hashSetFalseNegatives = verifyZeroFalseNegatives(hashSet, entryCount, 'HashSetChecker');
  const hashSetFalsePositives = countFalsePositives(hashSet);
  const hashSetLookup = measureLookupTime(hashSet);
  const hashSetMetrics = {
    heapBytes: hashSetHeapBytes,
    falsePositives: hashSetFalsePositives,
    falsePositiveRate: hashSetFalsePositives / ABSENT_LOOKUPS,
    falseNegatives: hashSetFalseNegatives,
    lookup: {
      lookups: hashSetLookup.lookups,
      averageNanoseconds: hashSetLookup.averageNanoseconds,
      absentNameHits: hashSetLookup.absentNameHits
    }
  };
  hashSet = null;
  global.gc();

  const memorySavedBytes = hashSetMetrics.heapBytes - bloomMetrics.bitArrayBytes;
  const memorySavedPercentage =
    hashSetMetrics.heapBytes > 0
      ? (memorySavedBytes / hashSetMetrics.heapBytes) * 100
      : 0;

  return {
    entries: entryCount,
    bloomFilter: bloomMetrics,
    hashSet: hashSetMetrics,
    comparison: {
      memorySavedBytes,
      memorySavedPercentage
    }
  };
}

const scales = ENTRY_SCALES.map(runScaleBenchmark);
const largestScale = scales[scales.length - 1];

const results = {
  generatedAt: new Date().toISOString(),
  nodeVersion: process.version,
  methodology:
    'Usernames generated inside the measured insertion loop; Bloom Filter bit array bytes compared against Hash Set V8 heap growth.',
  configuration: {
    scales: ENTRY_SCALES,
    absentLookups: ABSENT_LOOKUPS,
    warmupLookups: WARMUP_LOOKUPS,
    timedLookups: TIMED_LOOKUPS,
    targetFalsePositiveRate: FALSE_POSITIVE_TARGET
  },
  scales,
  comparison: {
    entries: largestScale.entries,
    memorySavedBytes: largestScale.comparison.memorySavedBytes,
    memorySavedPercentage: largestScale.comparison.memorySavedPercentage
  }
};

const outputPath = path.join(__dirname, '..', 'benchmark-results.json');
fs.writeFileSync(outputPath, `${JSON.stringify(results, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(results, null, 2)}\n`);
