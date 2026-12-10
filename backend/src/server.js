require('dotenv').config();
const express = require('express');
const cors = require('cors');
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
  try {
    const raw = req.body && req.body.username;
    if (typeof raw !== 'string') {
      return res.status(400).json({ error: 'Username must be text' });
    }

    const username = raw.trim().toLowerCase();
    if (!username || username.length > 30) {
      return res.status(400).json({ error: 'Username must be 1 to 30 characters' });
    }

    const bloomStart = performance.now();
    let dbQueried = false;
    let available = true;

    if (bloom.mightContain(username)) {
      dbQueried = true;
      const existing = await users.findOne({ username });
      if (existing) {
        available = false;
      }
    }
    const bloomTimeMs = performance.now() - bloomStart;

    const hashStart = performance.now();
    hashset.mightContain(username);
    const hashTimeMs = performance.now() - hashStart;

    if (available) {
      try {
        await users.insertOne({ username });
        bloom.add(username);
        hashset.add(username);
      } catch (err) {
        if (err.code === 11000) {
          available = false;
        } else {
          throw err;
        }
      }
    }

    res.json({
      available,
      bloom: { timeMs: bloomTimeMs, dbQueried },
      hashset: { timeMs: hashTimeMs },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

const PORT = process.env.PORT || 3000;

async function start() {
  users = await connect();
  bloom = new BloomFilter(20000, 0.01);
  hashset = new HashSetChecker(20000, 0.01);

  const cursor = users.find({}, { projection: { username: 1, _id: 0 } });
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
