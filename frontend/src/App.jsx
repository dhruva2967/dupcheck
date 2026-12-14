
import { useState, useEffect } from "react";
import { fetchApiJson } from "./config/api";
import "./App.css";

function App() {
  const [activeSection, setActiveSection] = useState("checker");

  const [username, setUsername] = useState("");
  const [algorithm, setAlgorithm] = useState("bloom");

  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [benchmark, setBenchmark] = useState(null);
  const [selectedScaleEntries, setSelectedScaleEntries] = useState(1_000_000);
  const [benchmarkError, setBenchmarkError] = useState("");
  const [benchmarkLoading, setBenchmarkLoading] = useState(false);

  // Load benchmark whenever its section is opened
  useEffect(() => {
    if (activeSection !== "benchmark") return;

    async function loadBenchmark() {
      setBenchmarkLoading(true);
      setBenchmarkError("");

      try {
        const data = await fetchApiJson("/benchmark");
        setBenchmark(data);
      } catch (err) {
        setBenchmarkError(err.message);
      } finally {
        setBenchmarkLoading(false);
      }
    }

    loadBenchmark();
  }, [activeSection]);

  // Check username availability
  async function handleSubmit(event) {
    event.preventDefault();

    const trimmed = username.trim();

    if (!trimmed) {
      setError("Please enter a username");
      setResult(null);
      return;
    }

    setLoading(true);
    setError("");
    setResult(null);

    try {
      const data = await fetchApiJson("/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: trimmed, algorithm })
      });

      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function Metric({ label, value }) {
    const benchmarkScales = benchmark?.scales || [];
  const activeScale =
    benchmarkScales.find((scale) => scale.entries === selectedScaleEntries) ||
    benchmarkScales[benchmarkScales.length - 1] ||
    null;

  return (
      <div className="metric">
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
    );
  }

  function formatBytes(bytes) {
    if (bytes >= 1024 * 1024) {
      return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    }
    return `${(bytes / 1024).toFixed(2)} KB`;
  }

  function formatMicroseconds(nanoseconds) {
    return `${(nanoseconds / 1000).toFixed(3)} μs`;
  }

  const benchmarkScales = benchmark?.scales || [];
  const activeScale =
    benchmarkScales.find((scale) => scale.entries === selectedScaleEntries) ||
    benchmarkScales[benchmarkScales.length - 1] ||
    null;

  return (
    <div className="app">
      <main className="dashboard">

        {/* HEADER */}
        <header className="app-header">
          <h1>DupCheck</h1>
          <p>Username Availability & Algorithm Analysis</p>
        </header>

        {/* NAVIGATION BUTTONS */}
        <nav className="section-navigation">
          <button
            type="button"
            className={activeSection === "checker" ? "nav-button active" : "nav-button"}
            onClick={() => setActiveSection("checker")}
          >
            Username Checker
          </button>

          <button
            type="button"
            className={activeSection === "benchmark" ? "nav-button active" : "nav-button"}
            onClick={() => setActiveSection("benchmark")}
          >
            Algorithm Benchmark
          </button>
        </nav>

        {/* USERNAME CHECKER SECTION */}
        {activeSection === "checker" && (
          <section className="checker">
            <div className="user-icon" aria-hidden="true">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
            </div>

            <h2>Check Username Availability</h2>
            <p className="subtitle">
              Find out whether a username is already registered.
            </p>

            <form onSubmit={handleSubmit}>
              <div className="field">
                <label htmlFor="username">Enter Username</label>
                <input
                  id="username"
                  type="text"
                  placeholder="username"
                  maxLength={30}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="off"
                />
              </div>

              <div className="field">
                <label htmlFor="algorithm">Select Algorithm</label>
                <select
                  id="algorithm"
                  value={algorithm}
                  onChange={(e) => setAlgorithm(e.target.value)}
                >
                  <option value="bloom">Bloom Filter</option>
                  <option value="hashset">Hash Set</option>
                </select>
              </div>

              <button type="submit" disabled={loading}>
                {loading ? "Checking..." : "Check Availability"}
              </button>
            </form>

            {error && <div className="output taken">{error}</div>}

            {result && (
              <div className="results">
                <div className={`output ${result.available ? "available" : "taken"}`}>
                  {result.available
                    ? "Username is available"
                    : "Username is not available"}
                </div>

                <h3>Query Performance</h3>

                <Metric label="Username" value={result.username} />

                <Metric
                  label="Algorithm"
                  value={result.algorithm === "bloom" ? "Bloom Filter" : "Hash Set"}
                />

                <Metric
                  label="Lookup Time"
                  value={`${result.lookupTimeMs.toFixed(4)} ms`}
                />

                {result.algorithm === "bloom" && (
                  <>
                    <Metric
                      label="Bloom Filter Result"
                      value={
                        result.bloomResult
                          ? "Possibly present"
                          : "Definitely not present"
                      }
                    />

                    <Metric
                      label="Exact Storage Verification"
                      value={
                        result.storageLookupPerformed ? "Performed" : "Not required"
                      }
                    />
                  </>
                )}

                <Metric
                  label="Registration Time"
                  value={`${result.registrationTimeMs.toFixed(4)} ms`}
                />

                <Metric
                  label="Total Processing Time"
                  value={`${result.totalTimeMs.toFixed(4)} ms`}
                />
              </div>
            )}
          </section>
        )}

        {/* ALGORITHM BENCHMARK SECTION */}
        {activeSection === "benchmark" && (
          <section className="comparison">
            <h2>Algorithm Comparison</h2>
            <p className="section-subtitle">
              Performance comparison using experimental results.
            </p>

            {benchmarkLoading && (
              <p className="loading-text">Loading benchmark results...</p>
            )}

            {benchmarkError && (
              <div className="output taken">{benchmarkError}</div>
            )}

            {activeScale && !benchmarkLoading && (
              <>
                <div className="section-navigation" aria-label="Benchmark scale">
                  {benchmarkScales.map((scale) => (
                    <button
                      key={scale.entries}
                      type="button"
                      className={
                        activeScale.entries === scale.entries
                          ? "nav-button active"
                          : "nav-button"
                      }
                      onClick={() => setSelectedScaleEntries(scale.entries)}
                    >
                      {scale.entries.toLocaleString()} entries
                    </button>
                  ))}
                </div>

                <div className="highlight-card">
                  <span>Memory Saved with Bloom Filter</span>
                  <strong>
                    {activeScale.comparison.memorySavedPercentage.toFixed(2)}%
                  </strong>
                  <small>
                    Bit array vs. Hash Set heap growth at{" "}
                    {activeScale.entries.toLocaleString()} entries
                  </small>
                </div>

                <div className="benchmark-config">
                  <div>
                    <strong>{activeScale.entries.toLocaleString()}</strong>
                    <span>Stored Entries</span>
                  </div>

                  <div>
                    <strong>{benchmark.configuration.absentLookups.toLocaleString()}</strong>
                    <span>Absent Test Names</span>
                  </div>

                  <div>
                    <strong>{benchmark.configuration.timedLookups.toLocaleString()}</strong>
                    <span>Timed Lookups</span>
                  </div>
                </div>

                <h3>Memory Usage</h3>

                <div className="algorithm-grid">
                  <div className="algorithm-card">
                    <h4>Bloom Filter</h4>
                    <strong>
                      {formatBytes(activeScale.bloomFilter.bitArrayBytes)}
                    </strong>
                    <span>Bit array size</span>
                    <p>
                      {activeScale.bloomFilter.bits.toLocaleString()} bits
                    </p>
                  </div>

                  <div className="algorithm-card">
                    <h4>Hash Set</h4>
                    <strong>
                      {formatBytes(activeScale.hashSet.heapBytes)}
                    </strong>
                    <span>V8 heap growth</span>
                    <p>Includes stored username strings</p>
                  </div>
                </div>

                <h3>Lookup Performance</h3>

                <div className="algorithm-grid">
                  <div className="algorithm-card">
                    <h4>Bloom Filter</h4>
                    <strong>
                      {formatMicroseconds(
                        activeScale.bloomFilter.lookup.averageNanoseconds
                      )}
                    </strong>
                    <span>Average lookup time</span>
                  </div>

                  <div className="algorithm-card">
                    <h4>Hash Set</h4>
                    <strong>
                      {formatMicroseconds(
                        activeScale.hashSet.lookup.averageNanoseconds
                      )}
                    </strong>
                    <span>Average lookup time</span>
                  </div>
                </div>

                <h3>False Positive &amp; Negative Analysis</h3>

                <div className="algorithm-grid">
                  <div className="algorithm-card">
                    <h4>Bloom Filter</h4>
                    <strong>
                      {activeScale.bloomFilter.falsePositives} /{" "}
                      {benchmark.configuration.absentLookups}
                    </strong>
                    <span>
                      {(activeScale.bloomFilter.falsePositiveRate * 100).toFixed(2)}%
                      {" "}observed rate
                    </span>
                    <p>
                      False negatives: {activeScale.bloomFilter.falseNegatives}
                    </p>
                  </div>

                  <div className="algorithm-card">
                    <h4>Hash Set</h4>
                    <strong>
                      {activeScale.hashSet.falsePositives} /{" "}
                      {benchmark.configuration.absentLookups}
                    </strong>
                    <span>
                      {(activeScale.hashSet.falsePositiveRate * 100).toFixed(2)}%
                      {" "}observed rate
                    </span>
                    <p>
                      False negatives: {activeScale.hashSet.falseNegatives}
                    </p>
                  </div>
                </div>

                <h3>Bloom Filter Configuration</h3>

                <Metric
                  label="Bit Array Size"
                  value={`${activeScale.bloomFilter.bits.toLocaleString()} bits`}
                />

                <Metric
                  label="Hash Functions"
                  value={activeScale.bloomFilter.hashFunctions}
                />

                <Metric
                  label="Target False Positive Rate"
                  value={`${(
                    benchmark.configuration.targetFalsePositiveRate * 100
                  ).toFixed(2)}%`}
                />

                <Metric
                  label="Warmup Lookups"
                  value={benchmark.configuration.warmupLookups.toLocaleString()}
                />

                <p className="benchmark-date">
                  Last benchmark:{" "}
                  {new Date(benchmark.generatedAt).toLocaleString()}
                </p>
              </>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

export default App;
