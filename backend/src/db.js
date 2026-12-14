const crypto = require('node:crypto');
const dns = require('node:dns');
const { MongoClient } = require('mongodb');

const DEFAULT_URI = 'mongodb://127.0.0.1:27017/dupcheck';
const DEFAULT_DB_NAME = 'dupcheck';
const DEFAULT_SEED_COUNT = 10_000;
const USERNAME_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';

let client = null;

function generateRandomUsername() {
  const length = 6 + crypto.randomInt(7);
  let username = '';
  for (let i = 0; i < length; i++) {
    username += USERNAME_CHARS[crypto.randomInt(USERNAME_CHARS.length)];
  }
  return username;
}

function resolveMongoUri(uri) {
  const candidate = uri === undefined ? (process.env.MONGODB_URI ?? DEFAULT_URI) : uri;
  if (typeof candidate !== 'string') {
    throw new Error(
      'Invalid MONGODB_URI. Expected a connection string starting with "mongodb://" or "mongodb+srv://".'
    );
  }

  const resolved = candidate.trim();
  if (
    !resolved ||
    (!resolved.startsWith('mongodb://') && !resolved.startsWith('mongodb+srv://'))
  ) {
    throw new Error(
      'Invalid MONGODB_URI. Expected a connection string starting with "mongodb://" or "mongodb+srv://".'
    );
  }
  return resolved;
}

async function seedUsersIfEmpty(users, seedCount = DEFAULT_SEED_COUNT) {
  if (seedCount <= 0) {
    return 0;
  }

  const existingCount = await users.estimatedDocumentCount();
  if (existingCount > 0) {
    return 0;
  }

  const uniqueUsernames = new Set();
  while (uniqueUsernames.size < seedCount) {
    uniqueUsernames.add(generateRandomUsername());
  }

  const docs = Array.from(uniqueUsernames, (username) => ({ username }));

  await users.insertMany(docs, { ordered: false });

  const sample = docs.slice(0, 5).map((doc) => doc.username);
  console.log(`Seeded ${docs.length} usernames. Sample: ${sample.join(', ')}`);

  return docs.length;
}

async function connect(options = {}) {
  const uri = resolveMongoUri(options.uri);
  const dbName = options.dbName ?? process.env.MONGODB_DB_NAME ?? DEFAULT_DB_NAME;
  const seedCount = options.seedCount ?? DEFAULT_SEED_COUNT;

  if (uri.startsWith('mongodb+srv://')) {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  }

  if (!client) {
    const nextClient = new MongoClient(uri);
    await nextClient.connect();
    client = nextClient;
  }

  const db = client.db(dbName);
  const users = db.collection('users');

  await users.createIndex({ username: 1 }, { unique: true });
  await seedUsersIfEmpty(users, seedCount);

  return users;
}

function getClient() {
  return client;
}

async function close() {
  if (client) {
    const activeClient = client;
    client = null;
    await activeClient.close();
  }
}

module.exports = {
  DEFAULT_URI,
  DEFAULT_DB_NAME,
  DEFAULT_SEED_COUNT,
  resolveMongoUri,
  seedUsersIfEmpty,
  connect,
  getClient,
  close
};
