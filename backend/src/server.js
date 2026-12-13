
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { performance } = require('node:perf_hooks');
const { connect } = require('./db');
const BloomFilter = require('./bloomFilter');
const HashSetChecker = require('./hashSetChecker');

const app = express();

app.use(cors());
app.use(express.json());

let users;
let bloom;
let hashset;

app.post('/submit', async (req, res) => {
  const totalStart = performance.now();

  try {
    // 1. Validate username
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

    // 2. Validate selected algorithm
    if (!['bloom', 'hashset'].includes(algorithm)) {
      return res.status(400).json({
        error: 'Select a valid algorithm: bloom or hashset'
      });
    }

    // 3. Check availability using ONLY the selected algorithm
    const lookupStart = performance.now();

    let available = false;
    let dbQueried = false;

    if (algorithm === 'bloom') {
      // Bloom Filter: false means definitely absent.
      // True means possibly present, so verify using MongoDB.
      if (bloom.mightContain(username)) {
        dbQueried = true;

        const existing = await users.findOne({ username });
        available = !existing;
      } else {
        available = true;
      }
    } else {
      // Hash Set: exact in-memory membership check.
      available = !hashset.mightContain(username);
    }

    const lookupTimeMs = performance.now() - lookupStart;

    // 4. Register if available
    let registrationTimeMs = 0;

    if (available) {
      const registrationStart = performance.now();

      try {
        await users.insertOne({ username });

        // Keep both data structures synchronized.
        bloom.add(username);
        hashset.add(username);
      } catch (err) {
        // MongoDB unique index protects against concurrent duplicates.
        if (err.code === 11000) {
          available = false;
        } else {
          throw err;
        }
      } finally {
        registrationTimeMs =
          performance.now() - registrationStart;
      }
    }

    // 5. Calculate total request processing time
    const totalTimeMs = performance.now() - totalStart;

    // 6. Print live metrics in the backend terminal
    console.log('\n========== DUPCHECK LIVE METRICS ==========');
    console.log(`Username          : ${username}`);
    console.log(`Selected Algorithm: ${
      algorithm === 'bloom' ? 'Bloom Filter' : 'Hash Set'
    }`);
    console.log(`Available         : ${available}`);
    console.log(`Lookup Time       : ${lookupTimeMs.toFixed(4)} ms`);
    console.log(`DB Lookup Queried : ${
      algorithm === 'bloom' ? dbQueried : 'N/A'
    }`);
    console.log(`Registration Time : ${registrationTimeMs.toFixed(4)} ms`);
    console.log(`Total Time        : ${totalTimeMs.toFixed(4)} ms`);
    console.log('============================================\n');

    // 7. Send only the result to the frontend
    return res.json({ available });

  } catch (err) {
    console.error('Submit error:', err);
    return res.status(500).json({
      error: 'Internal server error'
    });
  }
});

const PORT = process.env.PORT || 3000;

async function start() {
  users = await connect();

  bloom = new BloomFilter(20000, 0.01);
  hashset = new HashSetChecker();

  // Load existing usernames into both data structures.
  const cursor = users.find(
    {},
    { projection: { username: 1, _id: 0 } }
  );

  for await (const doc of cursor) {
    bloom.add(doc.username);
    hashset.add(doc.username);
  }

  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
