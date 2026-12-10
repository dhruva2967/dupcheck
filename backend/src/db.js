const dns = require('dns');
const { MongoClient } = require('mongodb');

dns.setServers(['8.8.8.8', '1.1.1.1']);

let client;

async function connect() {
  if (!client) {
    client = new MongoClient(process.env.MONGODB_URI);
    await client.connect();
  }

  const db = client.db('dupcheck');
  const users = db.collection('users');

  await users.createIndex({ username: 1 }, { unique: true });

  const count = await users.countDocuments();
  if (count === 0) {
    const docs = [];
    for (let i = 1; i <= 10000; i++) {
      docs.push({ username: `user${i}` });
    }
    await users.insertMany(docs);
  }

  return users;
}

async function close() {
  if (client) {
    await client.close();
    client = null;
  }
}

module.exports = { connect, close };
