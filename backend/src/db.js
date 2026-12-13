const dns = require('node:dns');
const { MongoClient } = require('mongodb');

const DEFAULT_URI = 'mongodb://127.0.0.1:27017/dupcheck';
const DEFAULT_DB_NAME = 'dupcheck';
const DEFAULT_SEED_COUNT = 10_000;

let client = null;

/**
 * Resolve and validate the MongoDB connection string.
 */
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

/**
 * Seed initial usernames (user1..userN) when the users collection is empty.
 */
async function seedUsersIfEmpty(users, seedCount = DEFAULT_SEED_COUNT) {
  if (seedCount <= 0) {
    return 0;
  }

  const existingCount = await users.estimatedDocumentCount();
  if (existingCount > 0) {
    return 0;
  }

  const docs = Array.from({ length: seedCount }, (_, index) => ({
    username: `user${index + 1}`
  }));

  await users.insertMany(docs, { ordered: false });
  return docs.length;
}

/**
 * Connect to MongoDB, ensure the unique username index, and seed if empty.
 */
async function connect(options = {}) {
  const uri = resolveMongoUri(options.uri);
  const dbName = options.dbName ?? process.env.MONGODB_DB_NAME ?? DEFAULT_DB_NAME;
  const seedCount = options.seedCount ?? DEFAULT_SEED_COUNT;

  // SRV lookups on some networks require public DNS resolvers for Atlas URIs.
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

/**
 * Close the active MongoDB client connection if open.
 */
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
