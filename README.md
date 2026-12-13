# DupCheck – Memory-Efficient Username Availability Checker

## 1. Problem Statement

In applications that support user registration, checking whether a username is already registered is a frequent operation. As the number of registered users increases, maintaining and searching through usernames can require significant memory and processing resources.

Traditional approaches that store complete usernames provide accurate results but may consume more memory. This project explores a memory-efficient alternative using a **Bloom Filter** and compares its performance with a **Hash Set**.

DupCheck is a username availability checker that uses these two data structures to evaluate membership, reduce unnecessary database lookups, and compare memory consumption, lookup time, and false-positive rates.

### Objectives

- Implement a Bloom Filter for memory-efficient username membership checking.
- Implement a Hash Set for exact username membership checking.
- Integrate both algorithms with a MongoDB database.
- Reduce unnecessary database queries using the Bloom Filter.
- Measure and compare memory usage and lookup performance.
- Provide a user interface to check username availability and view benchmark results.

---

## 2. Algorithms Chosen and Why

DupCheck implements two algorithms: Bloom Filter and Hash Set.

### 2.1 Bloom Filter

A Bloom Filter is a probabilistic data structure used to test whether an element may belong to a set.

Instead of storing complete usernames, it uses a fixed-size bit array and multiple hash functions to represent the inserted elements.

**Why was it chosen?**

- Requires less memory than storing complete usernames in many workloads.
- Supports fast membership checks.
- Can help avoid unnecessary database lookups.
- Suitable for applications that perform frequent membership queries.

**How it works**

1. **Initialization:** Create a bit array containing initially zero bits.
2. **Insertion:** Apply multiple hash functions to a username to calculate bit positions. Set those positions to 1.
3. **Lookup:** Apply the same hash functions to the username.
4. If any calculated bit is 0, the username is definitely absent.
5. If all calculated bits are 1, the username might be present and requires exact verification against MongoDB.

The Bloom Filter can produce false positives, but it does not produce false negatives when implemented and used correctly.

**Configuration**

For an expected capacity of 10,000 usernames and a target false-positive probability of 1%:

- Bit array size: 95,851 bits
- Number of hash positions: 7
- Bit array memory: approximately 12 KB

The optimal bit array size is calculated using:

\[
m = \frac{-n\ln(p)}{(\ln 2)^2}
\]

The optimal number of hash functions is:

\[
k = \frac{m}{n}\ln 2
\]

Where:

- \(m\) = number of bits in the filter
- \(n\) = expected number of elements
- \(p\) = target false-positive probability
- \(k\) = number of hash functions

### 2.2 Hash Set

A Hash Set stores complete usernames and uses hashing to support membership checking.

In this project, JavaScript's built-in `Set` is used through the `HashSetChecker` implementation.

**Why was it chosen?**

- Provides exact membership results.
- Does not produce false positives.
- Offers average constant-time membership checking.
- Serves as a useful comparison against the memory-efficient Bloom Filter.

**How it works**

1. Insert each username into the Hash Set.
2. Apply a membership check using the stored set.
3. If the username exists, report it as unavailable.
4. Otherwise, report it as available.

Unlike the Bloom Filter, the Hash Set stores the complete usernames and requires memory that grows with the number of stored elements.

---

## 3. System Workflow

DupCheck combines the frontend, backend, algorithms, and MongoDB.

1. The user enters a username in the React application.
2. The selected algorithm receives the membership-check request through the Node.js and Express backend.
3. The Bloom Filter or Hash Set checks whether the username exists.
4. For a Bloom Filter negative result, the username is definitely absent from the filter, so an availability database lookup can be skipped.
5. For a Bloom Filter positive result, MongoDB performs an exact lookup to verify whether the username is registered.
6. The Hash Set checks membership using its in-memory data structure.
7. If the username is available, it is registered in MongoDB and the in-memory checkers are updated.
8. The frontend displays the result and timing metrics.

### Technologies Used

- **Frontend:** React, CSS
- **Backend:** Node.js, Express.js
- **Database:** MongoDB
- **Algorithms:** Bloom Filter, Hash Set
- **Benchmarking:** Node.js performance measurement and memory statistics

---

## 4. Time and Space Complexity

Let:

- \(n\) = number of stored usernames
- \(m\) = number of bits in the Bloom Filter
- \(k\) = number of hash positions

| Operation | Bloom Filter | Hash Set |
|---|---|---|
| Insertion | O(k) | O(1) average |
| Lookup | O(k) | O(1) average |
| Space complexity | O(m) bits | O(n) stored elements |
| False positives | Possible | None |
| False negatives | None | None |

**Explanation:**

- Bloom Filter insertion and lookup require calculating \(k\) hash positions.
- Hash Set insertion and lookup take O(1) time on average, although worst-case behavior can be higher.
- Bloom Filter memory is determined by its configured bit array size.
- Hash Set memory increases with the number and size of stored usernames.

---

## 5. Trade-offs

| Aspect | Bloom Filter | Hash Set |
|---|---|---|
| Memory usage | Lower for the tested workload | Higher for the tested workload |
| Lookup speed | Depends on the number of hash positions | Very fast on average |
| Accuracy | Probabilistic | Exact |
| False positives | Possible | Not possible |
| False negatives | Not possible | Not possible |
| Deletion | Not supported by this implementation | Supported |
| Storage | Bit array | Complete usernames |

### Advantages of Bloom Filter

- Reduces memory requirements.
- Can skip database lookups for definite negative results.
- Useful for large datasets with frequent membership checks.

### Limitations of Bloom Filter

- False positives are possible.
- Positive results require exact database verification.
- Standard Bloom Filters do not support deletion.
- Its false-positive probability increases as more elements are inserted than expected.

### Advantages of Hash Set

- Exact membership results.
- Very fast average lookup time.
- Simple implementation and maintenance.

### Limitations of Hash Set

- Stores complete usernames.
- Consumes more memory in the measured workload.
- In-memory data must be synchronized with persistent storage.

**Design decision:** DupCheck uses the Bloom Filter when reducing memory usage and unnecessary database lookups is important, while the Hash Set provides an exact and fast alternative.

---

## 6. Benchmark Results

The Bloom Filter and Hash Set were evaluated using the same dataset and lookup workload.

### Benchmark Configuration

| Parameter | Value |
|---|---:|
| Number of stored usernames | 10,000 |
| Number of absent usernames for false-positive testing | 1,000 |
| Number of timed lookups | 100,000 |
| Target Bloom Filter false-positive probability | 1% |
| Bloom Filter bit array size | 95,851 bits |
| Number of hash positions | 7 |

The benchmark uses deterministic datasets for both algorithms. Memory measurements use forced garbage collection and heap statistics. Average lookup time is measured over 100,000 absent-name checks.

### Measured Results

| Metric | Bloom Filter | Hash Set |
|---|---:|---:|
| Total tracked memory | 111,586 bytes | 335,008 bytes |
| Average lookup time | 5.272 μs | 0.0455 μs |
| False positives | 13 / 1,000 | 0 / 1,000 |
| Observed false-positive rate | 1.3% | 0% |

### Memory Comparison

- Bloom Filter: approximately 108.97 KB
- Hash Set: approximately 327.16 KB
- Memory saved: 223,422 bytes
- Percentage of memory saved: **66.69%**

### Observations

1. The Bloom Filter used approximately 66.69% less tracked runtime memory than the Hash Set in this benchmark.
2. The Hash Set achieved a much faster average lookup time.
3. The Bloom Filter produced an observed false-positive rate of 1.3%, slightly above its configured 1% target.
4. The Hash Set produced no false positives in the tested dataset.
5. The Bloom Filter is designed primarily to reduce memory consumption and unnecessary database lookups, rather than to outperform the Hash Set in lookup speed.

**Note:** These are measured results from one benchmark run. Memory and timing values can vary depending on the Node.js version, system configuration, and execution environment. Rerun the benchmark to obtain updated measurements.

### Running the Benchmark

From the `backend` directory:

```bash
npm run benchmark
```

The benchmark results are printed in the terminal and saved to:

```text
backend/benchmark-results.json
```

---

## 7. Setup and Installation Instructions

### Prerequisites

Install the following before running the project:

- Node.js and npm
- MongoDB Atlas account or a local MongoDB installation
- Git
- Visual Studio Code (recommended)

### Step 1: Clone the Repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd dupcheck
```

Replace the placeholder with your actual GitHub repository URL.

### Step 2: Configure the Backend

Navigate to the backend directory:

```bash
cd backend
npm install
```

Create a `.env` file using the example configuration:

```bash
cp .env.example .env
```

Configure the environment variables:

```env
MONGODB_URI=your_mongodb_connection_string
MONGODB_DB_NAME=dupcheck
PORT=3000
```

Replace the MongoDB URI with your own MongoDB Atlas or local MongoDB connection string.

**Important:** Never commit your `.env` file or expose database credentials publicly.

### Step 3: Start the Backend

From the `backend` directory:

```bash
npm start
```

The backend runs at:

```text
http://localhost:3000
```

The application connects to MongoDB, creates a unique username index, seeds 10,000 sample usernames if the collection is empty, and loads the stored usernames into both in-memory checkers.

### Step 4: Start the Frontend

Open a second terminal and navigate to the frontend directory:

```bash
cd frontend
npm install
npm run dev
```

Open the Vite development URL displayed in the terminal, usually:

```text
http://localhost:5173
```

The DupCheck application is now ready to use.

### Optional: Run Without MongoDB

The backend also provides a local in-memory fallback:

```bash
npm run start:local
```

Run this command from the `backend` directory. This mode does not provide MongoDB persistence.

---

## 8. API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | Checks backend and MongoDB connectivity and reports username count. |
| POST | `/submit` | Checks username availability using the selected algorithm and registers available usernames. |
| GET | `/benchmark` | Returns the stored benchmark comparison results. |

### Example Request

```json
{
  "username": "chetana_test_2026",
  "algorithm": "bloom"
}
```

The supported algorithm values are:

- `bloom`
- `hashset`

### Example Response

```json
{
  "username": "user1",
  "algorithm": "bloom",
  "available": false,
  "lookupTimeMs": 0.15,
  "storageLookupPerformed": true,
  "bloomResult": true,
  "registrationTimeMs": 0,
  "totalTimeMs": 0.20
}
```

The timing values above are illustrative; actual values depend on execution.

**Note:** The `/submit` endpoint automatically registers a username when it is available. It is therefore both an availability check and a registration operation.

---

## 9. Testing

Run the backend automated test suite from the `backend` directory:

```bash
npm test
```

The tests cover:

- Bloom Filter sizing and insertion.
- Bloom Filter membership checking.
- False-positive behavior.
- Hash Set membership checking.
- Input validation.
- MongoDB initialization and data loading.
- Username availability and registration.
- Database duplicate-key handling.
- Health and benchmark endpoints.

The current verified test run completed with **16 tests passed and 0 failures**.

---

## 10. Future Improvements

- Synchronize in-memory checkers across multiple backend instances.
- Evaluate a scalable Bloom Filter for growing datasets.
- Explore deletion support using a Counting Bloom Filter.
- Extend benchmarking to larger datasets.
- Add a separate linear-search baseline for comparison.
- Improve deployment and production monitoring.

---

## 11. Conclusion

DupCheck demonstrates how probabilistic data structures can help reduce memory consumption and unnecessary database lookups in username availability checking.

The benchmark results show that the Bloom Filter used approximately 66.69% less tracked memory than the Hash Set in the tested workload, while the Hash Set provided faster lookup times and exact membership results.

The project highlights the importance of selecting data structures based on application requirements and demonstrates the trade-offs between memory efficiency, lookup performance, and accuracy.

---

**Project:** DupCheck  
**Domain:** Data Structures and Algorithms  
**Technologies:** React, Node.js, Express.js, MongoDB  
**Algorithms:** Bloom Filter and Hash Set