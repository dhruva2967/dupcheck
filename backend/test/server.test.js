const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  DEFAULT_URI,
  resolveMongoUri,
  seedUsersIfEmpty
} = require('../src/db');
const { createApp, initCheckers } = require('../src/server');
const BloomFilter = require('../src/bloomFilter');
const HashSetChecker = require('../src/hashSetChecker');

/**
 * In-memory fake MongoDB users collection supporting unique username constraints.
 */
function createFakeUsersCollection(initialUsernames = []) {
  const store = new Set(initialUsernames);
  let findOneCalls = 0;

  return {
    get findOneCalls() {
      return findOneCalls;
    },
    has(username) {
      return store.has(username);
    },
    async estimatedDocumentCount() {
      return store.size;
    },
    async countDocuments() {
      return store.size;
    },
    find() {
      const docs = Array.from(store, (username) => ({ username }));
      return {
        async *[Symbol.asyncIterator]() {
          for (const doc of docs) {
            yield doc;
          }
        }
      };
    },
    async findOne(query) {
      findOneCalls++;
      return store.has(query.username) ? { _id: query.username } : null;
    },
    async insertOne(doc) {
      if (store.has(doc.username)) {
        const err = new Error('E11000 duplicate key error');
        err.code = 11000;
        throw err;
      }
      store.add(doc.username);
      return { acknowledged: true, insertedId: doc.username };
    },
    async insertMany(docs) {
      for (const doc of docs) {
        if (store.has(doc.username)) {
          const err = new Error('E11000 duplicate key error');
          err.code = 11000;
          throw err;
        }
        store.add(doc.username);
      }
      return { acknowledged: true, insertedCount: docs.length };
    }
  };
}

async function withServer(app, fn) {
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('resolveMongoUri defaults to local MongoDB and validates schemes', () => {
  const previous = process.env.MONGODB_URI;
  delete process.env.MONGODB_URI;

  try {
    assert.equal(resolveMongoUri(), DEFAULT_URI);
    assert.equal(
      resolveMongoUri('  mongodb+srv://user:pass@cluster.example.net/dupcheck  '),
      'mongodb+srv://user:pass@cluster.example.net/dupcheck'
    );
    assert.throws(() => resolveMongoUri(''), /Invalid MONGODB_URI/);
    assert.throws(() => resolveMongoUri('postgres://localhost/db'), /Invalid MONGODB_URI/);
    assert.throws(() => resolveMongoUri(null), /Invalid MONGODB_URI/);
  } finally {
    if (previous !== undefined) {
      process.env.MONGODB_URI = previous;
    }
  }
});

test('seedUsersIfEmpty seeds empty collection and skips populated collection', async () => {
  const emptyCollection = createFakeUsersCollection();
  const inserted = await seedUsersIfEmpty(emptyCollection, 5);
  assert.equal(inserted, 5);
  assert.equal(await emptyCollection.estimatedDocumentCount(), 5);
  assert.equal(emptyCollection.has('user1'), true);
  assert.equal(emptyCollection.has('user5'), true);

  const skipped = await seedUsersIfEmpty(emptyCollection, 5);
  assert.equal(skipped, 0);
  assert.equal(await emptyCollection.estimatedDocumentCount(), 5);
});

test('initCheckers loads persisted MongoDB usernames into BloomFilter and HashSetChecker', async () => {
  const users = createFakeUsersCollection(['alice', 'bob', 'user1']);
  const { bloom, hashset } = await initCheckers(users);

  assert.equal(bloom.mightContain('alice'), true);
  assert.equal(bloom.mightContain('bob'), true);
  assert.equal(hashset.mightContain('alice'), true);
  assert.equal(hashset.mightContain('charlie'), false);
});

test('POST /submit with Bloom filter skips MongoDB on definite miss and inserts on registration', async () => {
  const users = createFakeUsersCollection(['user1']);
  const { bloom, hashset } = await initCheckers(users);
  const app = createApp({ users, bloom, hashset, logMetrics: false });

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: '  New_User  ', algorithm: 'bloom' })
    });

    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.username, 'new_user');
    assert.equal(body.algorithm, 'bloom');
    assert.equal(body.available, true);
    assert.equal(body.bloomResult, false);
    assert.equal(body.storageLookupPerformed, false);
    assert.equal(users.findOneCalls, 0);
    assert.equal(users.has('new_user'), true);
    assert.equal(typeof body.lookupTimeMs, 'number');
    assert.equal(typeof body.registrationTimeMs, 'number');
    assert.equal(typeof body.totalTimeMs, 'number');

    const secondResponse = await fetch(`${baseUrl}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'new_user', algorithm: 'bloom' })
    });

    assert.equal(secondResponse.status, 200);
    const secondBody = await secondResponse.json();
    assert.equal(secondBody.available, false);
    assert.equal(secondBody.bloomResult, true);
    assert.equal(secondBody.storageLookupPerformed, true);
    assert.equal(secondBody.registrationTimeMs, 0);
    assert.equal(users.findOneCalls, 1);
  });
});

test('POST /submit verifies Bloom false positives against MongoDB before rejecting', async () => {
  const users = createFakeUsersCollection();
  const bloom = new BloomFilter(100, 0.01);
  const hashset = new HashSetChecker();
  // Seed bloom filter without inserting into MongoDB to simulate a false positive.
  bloom.add('ghost_user');

  const app = createApp({ users, bloom, hashset, logMetrics: false });

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'ghost_user', algorithm: 'bloom' })
    });

    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.bloomResult, true);
    assert.equal(body.storageLookupPerformed, true);
    assert.equal(body.available, true);
    assert.equal(users.findOneCalls, 1);
    assert.equal(users.has('ghost_user'), true);
  });
});

test('POST /submit with HashSet handles availability and MongoDB duplicate-key races', async () => {
  const users = createFakeUsersCollection(['taken_in_db']);
  const bloom = new BloomFilter(100, 0.01);
  const hashset = new HashSetChecker();
  const app = createApp({ users, bloom, hashset, logMetrics: false });

  await withServer(app, async (baseUrl) => {
    const okRes = await fetch(`${baseUrl}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'fresh_user', algorithm: 'hashset' })
    });
    assert.equal(okRes.status, 200);
    const okBody = await okRes.json();
    assert.equal(okBody.available, true);
    assert.equal(okBody.bloomResult, null);
    assert.equal(okBody.storageLookupPerformed, false);
    assert.equal(users.has('fresh_user'), true);

    // Concurrent insert already exists in MongoDB even though hashset did not have it yet.
    const raceRes = await fetch(`${baseUrl}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'taken_in_db', algorithm: 'hashset' })
    });
    assert.equal(raceRes.status, 200);
    const raceBody = await raceRes.json();
    assert.equal(raceBody.available, false);
    assert.equal(raceBody.registrationTimeMs, 0);
    assert.equal(hashset.mightContain('taken_in_db'), true);
  });
});

test('POST /submit validates username and algorithm inputs', async () => {
  const users = createFakeUsersCollection();
  const { bloom, hashset } = await initCheckers(users);
  const app = createApp({ users, bloom, hashset, logMetrics: false });

  await withServer(app, async (baseUrl) => {
    const invalidPayloads = [
      { username: 123, algorithm: 'bloom' },
      { username: '   ', algorithm: 'bloom' },
      { username: 'a'.repeat(31), algorithm: 'bloom' },
      { username: 'valid_user', algorithm: 'invalid' }
    ];

    for (const payload of invalidPayloads) {
      const res = await fetch(`${baseUrl}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      assert.equal(res.status, 400);
    }
  });
});

test('GET /health and GET /benchmark return expected status and JSON responses', async () => {
  const users = createFakeUsersCollection(['user1', 'user2']);
  const { bloom, hashset } = await initCheckers(users);
  const missingBenchmarkPath = path.join(os.tmpdir(), `missing-bench-${Date.now()}.json`);
  const app = createApp({
    users,
    bloom,
    hashset,
    benchmarkPath: missingBenchmarkPath,
    logMetrics: false
  });

  await withServer(app, async (baseUrl) => {
    const rootRes = await fetch(`${baseUrl}/`);
    assert.equal(rootRes.status, 200);
    assert.deepEqual(await rootRes.json(), {
      status: 'ok',
      message: 'DupCheck backend is running'
    });

    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    assert.deepEqual(await healthRes.json(), {
      status: 'ok',
      database: 'connected',
      usernameCount: 2
    });

    const missingBenchRes = await fetch(`${baseUrl}/benchmark`);
    assert.equal(missingBenchRes.status, 404);
  });

  const existingBenchmarkPath = path.join(__dirname, '..', 'benchmark-results.json');
  const appWithBench = createApp({
    users,
    bloom,
    hashset,
    benchmarkPath: existingBenchmarkPath,
    logMetrics: false
  });

  await withServer(appWithBench, async (baseUrl) => {
    const benchRes = await fetch(`${baseUrl}/benchmark`);
    assert.equal(benchRes.status, 200);
    const data = await benchRes.json();
    assert.equal(typeof data.comparison.memorySavedPercentage, 'number');
  });

  assert.equal(fs.existsSync(missingBenchmarkPath), false);
});

test('CORS allows FRONTEND_URL and localhost in development, and restricts to FRONTEND_URL in production', async () => {
  const users = createFakeUsersCollection();
  const { bloom, hashset } = await initCheckers(users);

  const prodApp = createApp({
    users,
    bloom,
    hashset,
    logMetrics: false,
    frontendUrl: 'https://dupcheck-ui.onrender.com/',
    nodeEnv: 'production'
  });

  await withServer(prodApp, async (baseUrl) => {
    const allowedRes = await fetch(`${baseUrl}/`, {
      headers: { Origin: 'https://dupcheck-ui.onrender.com' }
    });
    assert.equal(
      allowedRes.headers.get('access-control-allow-origin'),
      'https://dupcheck-ui.onrender.com'
    );

    const localhostRes = await fetch(`${baseUrl}/`, {
      headers: { Origin: 'http://localhost:5173' }
    });
    assert.equal(localhostRes.headers.get('access-control-allow-origin'), null);

    const blockedRes = await fetch(`${baseUrl}/`, {
      headers: { Origin: 'https://evil.example.com' }
    });
    assert.equal(blockedRes.headers.get('access-control-allow-origin'), null);
  });

  const devApp = createApp({
    users,
    bloom,
    hashset,
    logMetrics: false,
    frontendUrl: '',
    nodeEnv: 'development'
  });

  await withServer(devApp, async (baseUrl) => {
    const localhostRes = await fetch(`${baseUrl}/`, {
      headers: { Origin: 'http://localhost:5173' }
    });
    assert.equal(
      localhostRes.headers.get('access-control-allow-origin'),
      'http://localhost:5173'
    );

    const blockedRes = await fetch(`${baseUrl}/`, {
      headers: { Origin: 'https://evil.example.com' }
    });
    assert.equal(blockedRes.headers.get('access-control-allow-origin'), null);
  });
});
