# DupCheck – Memory-Efficient Username Availability Checker

DupCheck is a username availability checker that demonstrates and compares two data structures: a **Bloom Filter** and a **Hash Set**. It uses a React frontend, a Node.js/Express backend, and MongoDB for persistent username storage.

**Live app:** https://dupcheck-frontend-ecwo.onrender.com  
**Backend API:** https://dupcheck-backend-vu0d.onrender.com  
**Repository:** https://github.com/dhruva2967/dupcheck

> **Deployment note:** The frontend and backend are deployed as separate services. Set the frontend's `VITE_API_URL` and the backend's `FRONTEND_URL` to the current service URLs in your hosting dashboard. Do not rely on old deployment URLs copied into documentation.

---

## 1. Problem Statement

Applications that support registration need to check whether a username is already in use. A conventional exact data structure such as a Hash Set stores the complete usernames and provides accurate membership checks, but its memory use grows with the number and length of stored usernames.

A Bloom Filter offers a memory-efficient alternative. It can tell whether a username is **definitely absent** or **possibly present**. Because it can produce false positives, a positive Bloom Filter result must be verified against the database before deciding that a username is unavailable.

DupCheck implements both approaches and provides a benchmark view to compare their memory use, lookup time, and false-positive behaviour.

## 2. Project Objectives

- Implement a Bloom Filter for probabilistic username membership checks.
- Implement a Hash Set for exact in-memory membership checks.
- Integrate the checkers with MongoDB.
- Use Bloom Filter negative results to avoid unnecessary database lookups.
- Register available usernames in MongoDB and update the in-memory checkers.
- Compare the data structures using a repeatable benchmark.
- Provide a frontend for username checks and benchmark results.

## 3. Technologies Used

| Layer | Technology |
|---|---|
| Frontend | React, Vite, CSS |
| Backend | Node.js, Express.js |
| Database | MongoDB |
| Probabilistic data structure | Bloom Filter |
| Exact data structure | JavaScript `Set` (Hash Set) |
| Benchmarking | Node.js performance and memory APIs |
| Deployment | Render |

## 4. Algorithms

### 4.1 Bloom Filter

A Bloom Filter is a probabilistic data structure that represents a set using a bit array and multiple hash positions.

**How it works**

1. **Initialization:** Create a bit array with all bits set to zero.
2. **Insertion:** Hash the username to calculate multiple bit positions, then set those bits to one.
3. **Lookup:** Calculate the same positions for the queried username.
4. If any calculated bit is zero, the username is **definitely not present**.
5. If all calculated bits are one, the username **might be present**. MongoDB must perform an exact lookup before the application reports it as unavailable.

A standard Bloom Filter can produce false positives, but it does not produce false negatives when it is correctly initialized and kept synchronized with the stored data.

**Sizing formulas**

For an expected number of elements $n$ and target false-positive probability $p$, the bit-array size is:

$$
m = \frac{-n\ln(p)}{(\ln 2)^2}
$$

The approximate optimal number of hash functions is:

$$
k = \frac{m}{n}\ln 2
$$

Where:

- $m$ = number of bits in the filter
- $n$ = expected number of elements
- $p$ = target false-positive probability
- $k$ = number of hash positions

The implementation uses SHA-256-derived positions with double hashing. The benchmark uses a 1% target false-positive probability.

### 4.2 Hash Set

The Hash Set implementation uses JavaScript's built-in `Set` through `HashSetChecker`.

**How it works**

1. Store each username in the set.
2. Check membership using `Set.has()`.
3. If the username is present, it is unavailable.
4. Otherwise, it is available.

A Hash Set provides exact membership results and does not produce false positives. Its memory use grows as usernames are added.

### 4.3 Comparison

| Property | Bloom Filter | Hash Set |
|---|---|---|
| Membership result | Probabilistic | Exact |
| Average lookup complexity | $O(k)$ | $O(1)$ average |
| Insertion complexity | $O(k)$ | $O(1)$ average |
| Space | $O(m)$ bits | Grows with stored elements |
| False positives | Possible | None |
| False negatives | None when correctly maintained | None |
| Standard deletion | Not supported | Supported |

## 5. System Workflow

1. The user enters a username and selects Bloom Filter or Hash Set in the React frontend.
2. The frontend sends the request to the Express backend.
3. The backend normalizes the username by trimming whitespace and converting it to lowercase.
4. **Bloom Filter option:**
   - If the Bloom Filter says the username is definitely absent, the preliminary MongoDB availability lookup is skipped.
   - If the Bloom Filter says it might be present, MongoDB performs an exact lookup.
5. **Hash Set option:** The in-memory Hash Set checks whether the username is present.
6. If the username is available, the backend inserts it into MongoDB and updates both in-memory checkers.
7. The backend returns the availability result and timing information to the frontend.

MongoDB is the persistent source of truth for registered usernames. A unique index on `username` helps prevent duplicate registrations.

> **Important:** The Bloom Filter is not the final authority for a positive result. A possible match is verified against MongoDB. The in-memory checkers are initialized from the stored usernames when the backend starts.

## 6. Benchmarking

The benchmark compares the Bloom Filter and Hash Set using generated usernames at three dataset sizes. It measures data-structure memory, average membership lookup time, and false positives for absent usernames.

### Benchmark configuration

| Parameter | Value |
|---|---:|
| Stored usernames | 10,000 / 100,000 / 1,000,000 |
| Absent usernames used for false-positive checks | 1,000 |
| Warm-up lookups per data structure | 10,000 |
| Timed lookups per data structure | 100,000 |
| Target false-positive probability | 1% |
| Node.js version recorded in benchmark output | v24.18.0 |

The benchmark checks all inserted usernames for false negatives and tests 1,000 absent usernames for false positives. The timed lookup workload repeatedly checks absent usernames.

### 6.1 Memory comparison

| Stored usernames | Bloom Filter bit array | Hash Set heap growth | Memory saved |
|---:|---:|---:|---:|
| 10,000 | 11.7 KB | 636.9 KB | 98.16% |
| 100,000 | 117.0 KB | 5.56 MB | 97.94% |
| 1,000,000 | 1.14 MB | 50.52 MB | 97.74% |

### 6.2 Average lookup time

| Stored usernames | Bloom Filter | Hash Set |
|---:|---:|---:|
| 10,000 | 2.371 μs | 0.021 μs |
| 100,000 | 2.368 μs | 0.029 μs |
| 1,000,000 | 9.621 μs | 0.278 μs |

### 6.3 False-positive results

| Stored usernames | Bloom Filter false positives | Observed rate | Hash Set false positives |
|---:|---:|---:|---:|
| 10,000 | 9 / 1,000 | 0.9% | 0 / 1,000 |
| 100,000 | 10 / 1,000 | 1.0% | 0 / 1,000 |
| 1,000,000 | 11 / 1,000 | 1.1% | 0 / 1,000 |

No false negatives were observed for either data structure in these benchmark runs.

### 6.4 Observations

- In these measurements, the Bloom Filter used approximately 97.7%–98.2% less tracked memory than the Hash Set.
- The Hash Set had faster average in-memory lookup times.
- The Bloom Filter's observed false-positive rates were close to its configured 1% target.
- The Hash Set returned exact membership results and had no false positives.
- The Bloom Filter's main advantage in this application is its compact representation and ability to skip a database lookup for definite negatives, not faster raw lookup time.

**Benchmark methodology and limitation:** The Bloom Filter memory figure is the size of its bit array. The Hash Set figure is the measured increase in V8 heap usage after inserting the usernames. These are different measurement methods, so the memory-saved percentages should be understood as an implementation-level comparison for this benchmark, not a universal or perfectly like-for-like memory measurement. Lookup timings are in-memory data-structure timings; they do not represent full HTTP request time or MongoDB network latency. Results can vary with the machine, Node.js version, and runtime conditions.

### Run the benchmark

From the `backend` directory:

```bash
npm install
npm run benchmark
```

The benchmark requires Node.js to run with garbage collection exposed; the `benchmark` npm script already uses `--expose-gc`.

Results are printed in the terminal and written to:

```text
backend/benchmark-results.json
```

## 7. Installation and Local Setup

### Prerequisites

- Node.js and npm
- MongoDB Atlas account or local MongoDB installation
- Git
- A code editor such as Visual Studio Code

### Step 1: Clone the repository

```bash
git clone https://github.com/dhruva2967/dupcheck.git
cd dupcheck
```

### Step 2: Configure the backend

```bash
cd backend
npm install
```

Create a `.env` file in the `backend` directory. You can use `.env.example` as a starting point:

```env
MONGODB_URI=mongodb://127.0.0.1:27017/dupcheck
MONGODB_DB_NAME=dupcheck
PORT=3000
FRONTEND_URL=http://localhost:5173
```

For MongoDB Atlas, replace `MONGODB_URI` with your Atlas connection string. Keep credentials private and never commit `.env`.

### Step 3: Start the backend

From the `backend` directory:

```bash
npm start
```

The backend listens on the port specified by `PORT`, or port `3000` by default.

On startup, the backend connects to MongoDB, creates a unique index on the username field, seeds 10,000 sample usernames if the collection is empty, and loads stored usernames into the Bloom Filter and Hash Set.

### Step 4: Configure and start the frontend

Open a second terminal:

```bash
cd frontend
npm install
```

Create `frontend/.env`:

```env
VITE_API_URL=http://localhost:3000
```

Start the Vite development server:

```bash
npm run dev
```

Open the local URL printed by Vite, usually:

```text
http://localhost:5173
```

## 8. API Endpoints

The backend exposes the following routes:

| Method | Endpoint | Description |
|---|---|---|
| GET | `/` | Returns a message confirming that the backend is running. |
| GET | `/health` | Checks database connectivity and returns the stored username count. |
| POST | `/submit` | Checks username availability using the selected algorithm and registers the username if available. |
| GET | `/benchmark` | Returns the saved benchmark results. |

### Example request

`POST /submit`

```json
{
  "username": "sample_user",
  "algorithm": "bloom"
}
```

Supported `algorithm` values:

- `bloom`
- `hashset`

### Example response

```json
{
  "username": "sample_user",
  "algorithm": "bloom",
  "available": true,
  "lookupTimeMs": 0.15,
  "storageLookupPerformed": false,
  "bloomResult": false,
  "registrationTimeMs": 2.1,
  "totalTimeMs": 2.3
}
```

The values above are illustrative only; actual values depend on the request and runtime environment.

**Note:** `/submit` is both an availability-check and registration endpoint. When a username is available, the backend registers it automatically.

## 9. Running Without MongoDB (Local Mode)

The repository also includes a local in-memory backend mode:

```bash
cd backend
npm install
npm run start:local
```

This mode uses an in-memory collection of sample usernames and does not provide MongoDB persistence. Use the regular `npm start` command when testing the MongoDB-backed application.

## 10. Tests

Run the backend automated test suite from the `backend` directory:

```bash
npm test
```

The test suite covers the implemented Bloom Filter, Hash Set, input validation, database initialization and data loading, username checking and registration, duplicate-key handling, and API endpoints.

The number of passing tests is not stated here because it can change as the test suite changes. Use the output from the current `npm test` run as the authoritative result.

## 11. Deployment on Render

Deploy the backend and frontend as separate Render services connected to this repository.

### Backend – Web Service

| Setting | Value |
|---|---|
| Root Directory | `backend` |
| Build Command | `npm install` |
| Start Command | `npm start` |

Configure these environment variables in the backend service:

```env
MONGODB_URI=your_mongodb_atlas_connection_string
MONGODB_DB_NAME=dupcheck
NODE_ENV=production
FRONTEND_URL=https://dupcheck-frontend-ecwo.onrender.com
```

Render provides the `PORT` environment variable to a Web Service; the backend uses `process.env.PORT` when available.

### Frontend – Static Site

| Setting | Value |
|---|---|
| Root Directory | `frontend` |
| Build Command | `npm install && npm run build` |
| Publish Directory | `dist` |

Configure this frontend environment variable:

```env
VITE_API_URL=https://dupcheck-backend-vu0d.onrender.com
```

If you change a frontend build environment variable, trigger a new frontend deployment so the value is included in the build.

The backend's `FRONTEND_URL` must match the deployed frontend origin so the Express CORS configuration allows the browser requests.

## 12. Limitations and Future Improvements

- A standard Bloom Filter does not support deletion; a Counting Bloom Filter could be explored if deletion is required.
- The false-positive rate can increase if more elements are inserted than the filter was sized for.
- In-memory checkers are initialized when the backend starts. Multiple backend instances would need a synchronization strategy.
- Benchmarking can be extended with repeated runs, additional workload mixes, and end-to-end API/database measurements.
- Production monitoring and error reporting can be improved.

## 13. Conclusion

DupCheck demonstrates the trade-off between a compact probabilistic data structure and an exact Hash Set for username membership checks. In the recorded benchmark, the Bloom Filter used substantially less tracked memory, while the Hash Set delivered faster in-memory lookups and exact results.

The project illustrates how a Bloom Filter can reduce unnecessary database lookups by quickly identifying usernames that are definitely absent, while MongoDB remains responsible for exact verification and persistent registration.

---

**Project:** DupCheck  
**Domain:** Data Structures and Algorithms  
**Technologies:** React, Node.js, Express.js, MongoDB  
**Algorithms:** Bloom Filter and Hash Set
