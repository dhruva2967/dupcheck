
const express = require('express');
const cors = require('cors');
const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');

const BloomFilter = require('./bloomFilter');
const HashSetChecker = require('./hashSetChecker');

const app = express();

app.use(cors());
app.use(express.json());

// Temporary storage for local testing
const users = new Set();

// Initialize both algorithms
const bloom = new BloomFilter(20000, 0.01);
const hashset = new HashSetChecker();

// Insert 10,000 existing usernames
for (let i = 1; i <= 10000; i++) {
  const username = `user${i}`;

  users.add(username);
  bloom.add(username);
  hashset.add(username);
}

// Username availability API
app.post('/submit', (req, res) => {
  const totalStart = performance.now();

  try {
    const raw = req.body && req.body.username;
    const algorithm = req.body && req.body.algorithm;

    if (typeof raw !== 'string') {
      return res.status(400).json({
        error: 'Username must be text'
      });
    }

    const username = raw.trim().toLowerCase();

    if (!username || username.length > 30) {
      return res.status(400).json({
        error: 'Username must be 1 to 30 characters'
      });
    }

    if (!['bloom', 'hashset'].includes(algorithm)) {
      return res.status(400).json({
        error: 'Select bloom or hashset'
      });
    }

    const lookupStart = performance.now();

    let available;
    let storageLookupPerformed = false;
    let bloomResult = null;

    if (algorithm === 'bloom') {
      bloomResult = bloom.mightContain(username);

      if (bloomResult) {
        storageLookupPerformed = true;
        available = !users.has(username);
      } else {
        available = true;
      }
    } else {
      available = !hashset.mightContain(username);
    }

    const lookupTimeMs = performance.now() - lookupStart;

    let registrationTimeMs = 0;

    if (available) {
      const registrationStart = performance.now();

      users.add(username);
      bloom.add(username);
      hashset.add(username);

      registrationTimeMs = performance.now() - registrationStart;
    }

    const totalTimeMs = performance.now() - totalStart;

    const result = {
      username,
      algorithm,
      available,
      lookupTimeMs,
      storageLookupPerformed,
      bloomResult,
      registrationTimeMs,
      totalTimeMs
    };

    console.log('\n========== DUPCHECK LIVE METRICS ==========');
    console.log(`Username                 : ${username}`);
    console.log(`Selected Algorithm       : ${algorithm}`);
    console.log(`Available                : ${available}`);
    console.log(`Lookup Time              : ${lookupTimeMs.toFixed(4)} ms`);
    console.log(`Storage Lookup Performed : ${storageLookupPerformed}`);
    console.log(`Bloom Filter Result      : ${
      bloomResult === null
        ? 'Not applicable'
        : bloomResult
          ? 'Possibly present'
          : 'Definitely not present'
    }`);
    console.log(`Registration Time        : ${registrationTimeMs.toFixed(4)} ms`);
    console.log(`Total Processing Time    : ${totalTimeMs.toFixed(4)} ms`);
    console.log('============================================\n');

    return res.json(result);

  } catch (err) {
    console.error('Submit error:', err);

    return res.status(500).json({
      error: 'Internal server error'
    });
  }
});

// Benchmark comparison API
app.get('/benchmark', (req, res) => {
  try {
    const benchmarkPath = path.join(
      __dirname,
      '..',
      'benchmark-results.json'
    );

    if (!fs.existsSync(benchmarkPath)) {
      return res.status(404).json({
        error: 'Benchmark results not found. Run npm run benchmark first.'
      });
    }

    // Read the latest benchmark results on every request
    const benchmarkData = JSON.parse(
      fs.readFileSync(benchmarkPath, 'utf8')
    );

    return res.json(benchmarkData);

  } catch (err) {
    console.error('Benchmark error:', err);

    return res.status(500).json({
      error: 'Could not load benchmark results'
    });
  }
});

const PORT = 3000;

app.listen(PORT, () => {
  console.log(`Local testing server running at http://localhost:${PORT}`);
  console.log(`Benchmark API available at http://localhost:${PORT}/benchmark`);
});
