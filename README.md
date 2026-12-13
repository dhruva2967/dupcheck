# dupcheck
A username availability checker that uses a Bloom filter to save memory and skip unnecessary database lookups, benchmarked against a naive hash set.

## Member A: checkers and benchmark

The backend contains two in-memory checkers:

- `BloomFilter` uses a fixed bit array and double hashing. For a capacity of
  10,000 names and a 1% target false-positive probability, it allocates 95,851
  bits (about 12 KB) and uses 7 hash positions per name. It has no false
  negatives, but may report that an absent name is possibly present. It does not
  support deletion.
- `HashSetChecker` stores each complete name in a JavaScript `Set`; its checks
  have no false positives, but memory usage grows with the names stored.

Both expose `add(name)` and `mightContain(name)`. The Bloom filter's expected
bit count is `ceil(-n * ln(p) / (ln(2)^2))`; its hash count is
`max(1, round((m / n) * ln(2)))`.

From the `backend` directory, run the tests and benchmark:

```sh
npm test
npm run benchmark
```

The benchmark uses the same deterministic set of 10,000 names and 1,000
disjoint absent names for both checkers. It records forced-GC heap deltas,
Bloom filter bit-array size, observed false-positive rates, and average time
over 100,000 absent-name checks. Results are printed and saved to
`backend/benchmark-results.json`; memory and timing measurements depend on the
Node.js version and machine, so rerun the benchmark to refresh them. The filter
is designed to reduce memory use, not to beat the hash set's lookup speed.

## MongoDB Backend & Frontend Integration

### Configuration

Create `backend/.env` from `backend/.env.example`:

```sh
cp backend/.env.example backend/.env
```

Set `MONGODB_URI` to your MongoDB Atlas or local MongoDB connection string
(defaults to `mongodb://127.0.0.1:27017/dupcheck`), and optionally
`MONGODB_DB_NAME` (defaults to `dupcheck`) and `PORT` (defaults to `3000`).

On startup, `backend/src/db.js`:
- Connects to MongoDB and creates a unique index on `users.username`.
- Seeds `user1`..`user10000` if the `users` collection is empty.
- Loads all persisted usernames into `BloomFilter` and `HashSetChecker`.

### Running the App

1. Start the MongoDB-backed backend (from `backend/`):
   ```sh
   npm install
   npm start
   ```
   (Or run `npm run start:local` for the in-memory `Set` fallback without MongoDB.)

2. Start the React frontend (from `frontend/`):
   ```sh
   npm install
   npm run dev
   ```

### Backend Endpoints

- `GET /health` — Verifies MongoDB connectivity and reports stored username count.
- `POST /submit` — Checks username availability using `bloom` (querying MongoDB only on Bloom filter hits) or `hashset`, registers available usernames in MongoDB, and returns lookup/registration timing metrics.
- `GET /benchmark` — Returns the benchmark comparison metrics from `backend/benchmark-results.json`.

