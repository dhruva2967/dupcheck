require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { connect, close } = require('./db');
const BloomFilter = require('./bloomFilter');
const HashSetChecker = require('./hashSetChecker');

const DEFAULT_BENCHMARK_PATH = path.join(__dirname, '..', 'benchmark-results.json');
const DEFAULT_BLOOM_CAPACITY = 20_000;
const DEFAULT_FALSE_POSITIVE_RATE = 0.01;

/**
 * Load all persisted usernames from MongoDB into BloomFilter and HashSetChecker.
 */
async function initCheckers(users) {
  const existingCount =
    typeof users.estimatedDocumentCount === 'function'
      ? await users.estimatedDocumentCount()
      : 0;
  const capacity = Math.max(DEFAULT_BLOOM_CAPACITY, existingCount * 2);

  const bloom = new BloomFilter(capacity, DEFAULT_FALSE_POSITIVE_RATE);
  const hashset = new HashSetChecker();

  const cursor = users.find({}, { projection: { username: 1, _id: 0 } });
  for await (const doc of cursor) {
    if (doc && typeof doc.username === 'string') {
      bloom.add(doc.username);
      hashset.add(doc.username);
    }
  }

  return { bloom, hashset };
}

/**
 * Parse comma-separated allowed CORS origins from FRONTEND_URL.
 */
function parseAllowedOrigins(frontendUrl = process.env.FRONTEND_URL) {
  if (typeof frontendUrl !== 'string') {
    return [];
  }

  return frontendUrl
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

function isLocalhostOrigin(origin) {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
}

/**
 * Create an Express app wired to the MongoDB users collection and in-memory checkers.
 */
function createApp({
  users,
  bloom,
  hashset,
  benchmarkPath = DEFAULT_BENCHMARK_PATH,
  logMetrics = true,
  frontendUrl = process.env.FRONTEND_URL,
  nodeEnv = process.env.NODE_ENV
}) {
  if (!users || !bloom || !hashset) {
    throw new Error('createApp requires users, bloom, and hashset');
  }

  const app = express();
  const allowedOrigins = parseAllowedOrigins(frontendUrl);
  const isProduction = nodeEnv === 'production';

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          return callback(null, true);
        }

        const normalizedOrigin = origin.replace(/\/+$/, '');
        if (allowedOrigins.includes(normalizedOrigin)) {
          return callback(null, true);
        }

        if (!isProduction && isLocalhostOrigin(normalizedOrigin)) {
          return callback(null, true);
        }

        return callback(null, false);
      }
    })
  );
  app.use(express.json());

  app.get('/', (req, res) => {
    return res.json({
      status: 'ok',
      message: 'DupCheck backend is running'
    });
  });

  app.get('/health', async (req, res) => {
    try {
      const usernameCount =
        typeof users.estimatedDocumentCount === 'function'
          ? await users.estimatedDocumentCount()
          : null;
      return res.json({
        status: 'ok',
        database: 'connected',
        usernameCount
      });
    } catch (err) {
      console.error('Health check error:', err);
      return res.status(503).json({
        status: 'error',
        database: 'disconnected'
      });
    }
  });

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
      let storageLookupPerformed = false;
      let bloomResult = null;

      if (algorithm === 'bloom') {
        // Bloom Filter: false means definitely absent.
        // True means possibly present, so verify using MongoDB.
        bloomResult = bloom.mightContain(username);

        if (bloomResult) {
          storageLookupPerformed = true;
          const existing = await users.findOne(
            { username },
            { projection: { _id: 1 } }
          );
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
          bloom.add(username);
          hashset.add(username);
          registrationTimeMs = performance.now() - registrationStart;
        } catch (err) {
          // MongoDB unique index protects against concurrent duplicates.
          if (err && err.code === 11000) {
            available = false;
            bloom.add(username);
            hashset.add(username);
          } else {
            throw err;
          }
        }
      }

      // 5. Calculate total request processing time
      const totalTimeMs = performance.now() - totalStart;

      // 6. Print live metrics in the backend terminal
      if (logMetrics) {
        console.log('\n========== DUPCHECK LIVE METRICS ==========');
        console.log(`Username                 : ${username}`);
        console.log(`Selected Algorithm       : ${
          algorithm === 'bloom' ? 'Bloom Filter' : 'Hash Set'
        }`);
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
      }

      return res.json({
        username,
        algorithm,
        available,
        lookupTimeMs,
        storageLookupPerformed,
        bloomResult,
        registrationTimeMs,
        totalTimeMs
      });
    } catch (err) {
      console.error('Submit error:', err);
      return res.status(500).json({
        error: 'Internal server error'
      });
    }
  });

  app.get('/benchmark', (req, res) => {
    try {
      if (!fs.existsSync(benchmarkPath)) {
        return res.status(404).json({
          error: 'Benchmark results not found. Run npm run benchmark first.'
        });
      }

      const benchmarkData = JSON.parse(fs.readFileSync(benchmarkPath, 'utf8'));
      return res.json(benchmarkData);
    } catch (err) {
      console.error('Benchmark error:', err);
      return res.status(500).json({
        error: 'Could not load benchmark results'
      });
    }
  });

  return app;
}

const PORT = process.env.PORT || 3000;

async function start(port = PORT) {
  const users = await connect();
  const { bloom, hashset } = await initCheckers(users);
  const app = createApp({ users, bloom, hashset });

  const server = app.listen(port, () => {
    console.log(`Server running on http://localhost:${port}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await close();
      process.exit(0);
    });
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);

  return { app, server, users, bloom, hashset };
}

if (require.main === module) {
  start().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

module.exports = {
  createApp,
  initCheckers,
  start
};
