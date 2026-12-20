import { useState, useEffect, useRef, useId } from "react";
import { fetchApiJson } from "./config/api";
import "./App.css";

const ASCII_GLYPHS = [" ", ".", ":", "-", "=", "+", "*"];

function AsciiWaveBackground() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let animationFrameId = null;
    let width = 0;
    let height = 0;

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function draw(time) {
      ctx.clearRect(0, 0, width, height);

      const colStep = 9.5;
      const rowStep = 11.5;
      const cols = Math.ceil(width / colStep) + 1;
      const rows = Math.ceil(height / rowStep) + 1;
      const t = prefersReducedMotion ? 0 : time * 0.00028;

      ctx.font =
        '600 10.5px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      // Gentle open oval clearing on the lower-right, matching the reference composition
      const holeCx = width * 0.835;
      const holeCy = height * 0.77;
      const holeRx = Math.max(95, width * 0.095);
      const holeRy = Math.max(70, height * 0.13);

      for (let r = 0; r < rows; r++) {
        const y = r * rowStep;
        const ny = y / Math.max(height, 1);

        // Keep top header band pure white, softly fade in near the pill nav and fade out near bottom edge
        if (ny < 0.18 || ny > 0.96) continue;
        const topFade = Math.min(1, Math.max(0, (ny - 0.18) / 0.14));
        const bottomFade = Math.min(1, Math.max(0, (0.96 - ny) / 0.12));
        const verticalMask = Math.pow(topFade, 1.35) * Math.pow(bottomFade, 1.15);

        for (let c = 0; c < cols; c++) {
          const x = c * colStep;
          const nx = x / Math.max(width, 1);

          // Warping around the lower-right clearing for organic contour flow
          const hdx = (x - holeCx) / holeRx;
          const hdy = (y - holeCy) / holeRy;
          const holeDist = Math.sqrt(hdx * hdx + hdy * hdy);
          const holeMask = Math.min(1, Math.max(0, (holeDist - 0.82) / 0.55));
          const warp = holeDist > 0.001 ? Math.exp(-holeDist * 1.15) * 0.9 : 0;
          const wny = ny + (hdy / (holeDist + 0.35)) * warp * 0.14;

          // Layered organic wave ridges
          const wave1 = Math.sin(nx * 5.2 + wny * 8.6 + t * 1.4);
          const wave2 = Math.cos(nx * 9.8 - wny * 6.4 - t * 0.9);
          const wave3 = Math.sin((nx * 1.5 - wny * 2.2) * 5.5 + wave1 * 1.1 + t * 0.65);

          // Contour bands for left wave cluster & right swirling ribbons
          const contour = Math.sin(wny * 34 + wave1 * 2.6 + wave2 * 1.15 + t * 1.1);
          const field =
            0.38 * (wave1 * 0.5 + 0.5) +
            0.22 * (wave2 * 0.5 + 0.5) +
            0.24 * (wave3 * 0.5 + 0.5) +
            0.34 * (contour * 0.5 + 0.5);

          // Emphasize density on left mid/lower waves and right ribbon ridges
          const leftRidge =
            Math.exp(-Math.pow((nx - 0.16) / 0.24, 2)) *
            Math.exp(-Math.pow((ny - 0.56) / 0.34, 2)) *
            0.28;
          const rightRing =
            Math.exp(-Math.pow(holeDist - 1.38, 2) / 0.72) * 0.3;
          const upperRightWave =
            Math.exp(-Math.pow((nx - 0.86) / 0.16, 2)) *
            Math.exp(-Math.pow((ny - 0.36) / 0.12, 2)) *
            0.26;

          const intensity =
            (field - 0.34 + leftRidge + rightRing + upperRightWave) *
            verticalMask *
            holeMask;

          if (intensity <= 0.14) continue;

          // Map intensity to glyph weight & monochrome ink shade
          const clamped = Math.min(1, (intensity - 0.14) / 0.72);
          const glyphIndex = Math.min(
            ASCII_GLYPHS.length - 1,
            Math.max(1, Math.floor(clamped * (ASCII_GLYPHS.length - 1)) + 1)
          );
          const glyph = ASCII_GLYPHS[glyphIndex];
          if (glyph === " ") continue;

          // Lighter dots (#d4d4d4 -> #b5b5b5), darker dense crests (#525252 -> #262626)
          const shade = Math.round(212 - Math.pow(clamped, 1.25) * 165);
          ctx.fillStyle = `rgb(${shade}, ${shade}, ${shade})`;
          ctx.fillText(glyph, x, y);
        }
      }

      if (!prefersReducedMotion) {
        animationFrameId = window.requestAnimationFrame(draw);
      }
    }

    resize();
    draw(0);

    const handleResize = () => {
      resize();
      if (prefersReducedMotion) {
        draw(0);
      }
    };

    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      if (animationFrameId !== null) {
        window.cancelAnimationFrame(animationFrameId);
      }
    };
  }, []);

  return <canvas ref={canvasRef} className="wave-background" aria-hidden="true" />;
}

function formatCompactEntries(entries) {
  if (entries >= 1_000_000) {
    const m = entries / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (entries >= 1_000) {
    const k = entries / 1_000;
    return `${Number.isInteger(k) ? k : k.toFixed(1)}K`;
  }
  return String(entries);
}

function formatBytesCompact(bytes) {
  if (bytes >= 1024 * 1024) {
    const mb = bytes / (1024 * 1024);
    return `${mb >= 10 ? mb.toFixed(1) : mb.toFixed(2)} MB`;
  }
  if (bytes >= 1024) {
    const kb = bytes / 1024;
    return `${kb >= 100 ? kb.toFixed(0) : kb.toFixed(1)} KB`;
  }
  return `${bytes} B`;
}

function formatMicrosCompact(nanoseconds) {
  const us = nanoseconds / 1000;
  if (us >= 10) return `${us.toFixed(1)} μs`;
  if (us >= 1) return `${us.toFixed(2)} μs`;
  if (us >= 0.1) return `${us.toFixed(2)} μs`;
  return `${us.toFixed(3)} μs`;
}

function niceCeiling(maxVal) {
  if (maxVal <= 0) return 1;
  const pow = Math.pow(10, Math.floor(Math.log10(maxVal)));
  const scaled = maxVal / pow;
  if (scaled <= 1) return pow;
  if (scaled <= 1.2) return 1.2 * pow;
  if (scaled <= 1.5) return 1.5 * pow;
  if (scaled <= 2) return 2 * pow;
  if (scaled <= 2.5) return 2.5 * pow;
  if (scaled <= 3) return 3 * pow;
  if (scaled <= 5) return 5 * pow;
  if (scaled <= 6) return 6 * pow;
  return 10 * pow;
}

function SavingsRing({ percentage, ratio }) {
  const clamped = Math.min(100, Math.max(0, percentage));
  const size = 96;
  const stroke = 7;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);

  return (
    <div className="savings-ring" aria-hidden="true">
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255, 255, 255, 0.16)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#ffffff"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className="savings-ring-progress"
        />
      </svg>
      <div className="savings-ring-label">
        <strong>{ratio >= 10 ? `${ratio.toFixed(0)}×` : `${ratio.toFixed(1)}×`}</strong>
        <span>smaller</span>
      </div>
    </div>
  );
}

function ScaleModeToggle({ mode, onChange, label }) {
  return (
    <div className="chart-toggle" role="group" aria-label={label}>
      <button
        type="button"
        className={mode === "linear" ? "chart-toggle-btn active" : "chart-toggle-btn"}
        aria-pressed={mode === "linear"}
        onClick={() => onChange("linear")}
      >
        Linear
      </button>
      <button
        type="button"
        className={mode === "log" ? "chart-toggle-btn active" : "chart-toggle-btn"}
        aria-pressed={mode === "log"}
        onClick={() => onChange("log")}
      >
        Log
      </button>
    </div>
  );
}

function MemoryScalingChart({ scales, selectedEntries, onSelectScale, formatBytes }) {
  const [scaleMode, setScaleMode] = useState("linear");
  const [hoveredEntries, setHoveredEntries] = useState(null);
  const patternId = useId();

  if (!scales.length) return null;

  const width = 460;
  const height = 250;
  const padLeft = 58;
  const padRight = 16;
  const padTop = 26;
  const padBottom = 38;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const allValues = scales.flatMap((s) => [s.bloomFilter.bitArrayBytes, s.hashSet.heapBytes]);
  const maxVal = Math.max(...allValues, 1);
  const minPositive = Math.max(Math.min(...allValues.filter((v) => v > 0), 1024), 1);

  const linearMax = niceCeiling(maxVal);
  const logMinExp = Math.floor(Math.log10(minPositive));
  const logMaxExp = Math.ceil(Math.log10(maxVal));

  const getY = (val) => {
    if (val <= 0) return padTop + innerH;
    if (scaleMode === "log") {
      const clampedExp = Math.max(logMinExp, Math.log10(val));
      const span = Math.max(logMaxExp - logMinExp, 1);
      return padTop + innerH - ((clampedExp - logMinExp) / span) * innerH;
    }
    return padTop + innerH - (val / linearMax) * innerH;
  };

  const ticks =
    scaleMode === "log"
      ? Array.from({ length: logMaxExp - logMinExp + 1 }, (_, i) => Math.pow(10, logMinExp + i))
      : [0, 0.25, 0.5, 0.75, 1].map((f) => linearMax * f);

  const groupW = innerW / scales.length;
  const barW = Math.min(34, groupW * 0.27);
  const barGap = 12;

  const hoveredScale = scales.find((s) => s.entries === hoveredEntries) || null;
  const hoveredIndex = scales.findIndex((s) => s.entries === hoveredEntries);

  return (
    <div className="chart-card">
      <div className="chart-card-header">
        <div>
          <h4>Memory Across Scales</h4>
          <p>{scaleMode === "log" ? "Logarithmic" : "Linear"} scale · bytes allocated</p>
        </div>
        <ScaleModeToggle
          mode={scaleMode}
          onChange={setScaleMode}
          label="Memory chart scale"
        />
      </div>

      <div className="chart-legend">
        <span><i className="swatch swatch-bloom" />Bloom Filter</span>
        <span><i className="swatch swatch-hash" />Hash Set</span>
      </div>

      <div className="chart-stage">
        <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg" role="img" aria-label="Memory usage comparison across entry scales">
          <defs>
            <pattern id={patternId} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="6" height="6" fill="#e5e5e5" />
              <line x1="0" y1="0" x2="0" y2="6" stroke="#b3b3b3" strokeWidth="2" />
            </pattern>
          </defs>

          {ticks.map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#efefef"
                  strokeWidth="1"
                />
                <text x={padLeft - 8} y={y + 3.5} textAnchor="end" className="chart-axis-text">
                  {tick === 0 ? "0" : formatBytesCompact(tick)}
                </text>
              </g>
            );
          })}

          {scales.map((scale, i) => {
            const cx = padLeft + groupW * i + groupW / 2;
            const isSelected = scale.entries === selectedEntries;
            const isHovered = scale.entries === hoveredEntries;

            const bloomVal = scale.bloomFilter.bitArrayBytes;
            const hashVal = scale.hashSet.heapBytes;
            const bloomY = getY(bloomVal);
            const hashY = getY(hashVal);
            const bloomH = Math.max(bloomVal > 0 ? 3 : 0, padTop + innerH - bloomY);
            const hashH = Math.max(hashVal > 0 ? 3 : 0, padTop + innerH - hashY);

            return (
              <g
                key={scale.entries}
                className="chart-group"
                tabIndex={0}
                role="button"
                aria-label={`${scale.entries.toLocaleString()} entries: Bloom Filter ${formatBytes(bloomVal)}, Hash Set ${formatBytes(hashVal)}`}
                onClick={() => onSelectScale(scale.entries)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectScale(scale.entries);
                  }
                }}
                onMouseEnter={() => setHoveredEntries(scale.entries)}
                onMouseLeave={() => setHoveredEntries(null)}
                onFocus={() => setHoveredEntries(scale.entries)}
                onBlur={() => setHoveredEntries(null)}
              >
                <rect
                  x={cx - groupW * 0.42}
                  y={padTop - 6}
                  width={groupW * 0.84}
                  height={innerH + 10}
                  rx="10"
                  fill={isSelected ? "#f5f5f5" : isHovered ? "#fafafa" : "transparent"}
                />

                <rect
                  x={cx - barW - barGap / 2}
                  y={padTop + innerH - bloomH}
                  width={barW}
                  height={bloomH}
                  rx="5"
                  fill="#0a0a0a"
                  opacity={isSelected || isHovered ? 1 : 0.8}
                  className="chart-bar"
                />

                <rect
                  x={cx + barGap / 2}
                  y={padTop + innerH - hashH}
                  width={barW}
                  height={hashH}
                  rx="5"
                  fill={`url(#${patternId})`}
                  stroke="#a3a3a3"
                  strokeWidth="1"
                  opacity={isSelected || isHovered ? 1 : 0.82}
                  className="chart-bar"
                />

                <text
                  x={cx - barW / 2 - barGap / 2}
                  y={Math.max(padTop - 4, padTop + innerH - bloomH - 6)}
                  textAnchor="middle"
                  className="chart-value-text"
                >
                  {formatBytesCompact(bloomVal)}
                </text>
                <text
                  x={cx + barW / 2 + barGap / 2}
                  y={Math.max(padTop - 4, padTop + innerH - hashH - 6)}
                  textAnchor="middle"
                  className="chart-value-text"
                >
                  {formatBytesCompact(hashVal)}
                </text>

                <text
                  x={cx}
                  y={height - 12}
                  textAnchor="middle"
                  className={isSelected ? "chart-x-label active" : "chart-x-label"}
                >
                  {formatCompactEntries(scale.entries)}
                </text>
              </g>
            );
          })}

          <line
            x1={padLeft}
            y1={padTop + innerH}
            x2={width - padRight}
            y2={padTop + innerH}
            stroke="#d4d4d4"
            strokeWidth="1"
          />
        </svg>

        {hoveredScale && (
          <div
            className="chart-tooltip"
            style={{
              left: `${Math.min(82, Math.max(18, ((padLeft + groupW * hoveredIndex + groupW / 2) / width) * 100))}%`
            }}
          >
            <strong>{hoveredScale.entries.toLocaleString()} entries</strong>
            <div><span>Bloom Filter</span><b>{formatBytes(hoveredScale.bloomFilter.bitArrayBytes)}</b></div>
            <div><span>Hash Set</span><b>{formatBytes(hoveredScale.hashSet.heapBytes)}</b></div>
            <div className="tooltip-accent">
              <span>Memory Saved</span>
              <b>{hoveredScale.comparison.memorySavedPercentage.toFixed(2)}%</b>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function LookupLatencyChart({ scales, selectedEntries, onSelectScale, formatMicroseconds }) {
  const [scaleMode, setScaleMode] = useState("log");
  const [hoveredEntries, setHoveredEntries] = useState(null);
  const patternId = useId();

  if (!scales.length) return null;

  const width = 460;
  const height = 250;
  const padLeft = 58;
  const padRight = 16;
  const padTop = 26;
  const padBottom = 38;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const allValues = scales.flatMap((s) => [
    s.bloomFilter.lookup.averageNanoseconds,
    s.hashSet.lookup.averageNanoseconds
  ]);
  const maxVal = Math.max(...allValues, 1);
  const minPositive = Math.max(Math.min(...allValues.filter((v) => v > 0), 10), 1);

  const linearMax = niceCeiling(maxVal);
  const logMinExp = Math.floor(Math.log10(minPositive));
  const logMaxExp = Math.ceil(Math.log10(maxVal));

  const getY = (val) => {
    if (val <= 0) return padTop + innerH;
    if (scaleMode === "log") {
      const clampedExp = Math.max(logMinExp, Math.log10(val));
      const span = Math.max(logMaxExp - logMinExp, 1);
      return padTop + innerH - ((clampedExp - logMinExp) / span) * innerH;
    }
    return padTop + innerH - (val / linearMax) * innerH;
  };

  const ticks =
    scaleMode === "log"
      ? Array.from({ length: logMaxExp - logMinExp + 1 }, (_, i) => Math.pow(10, logMinExp + i))
      : [0, 0.25, 0.5, 0.75, 1].map((f) => linearMax * f);

  const groupW = innerW / scales.length;
  const barW = Math.min(34, groupW * 0.27);
  const barGap = 12;

  const hoveredScale = scales.find((s) => s.entries === hoveredEntries) || null;
  const hoveredIndex = scales.findIndex((s) => s.entries === hoveredEntries);

  return (
    <div className="chart-card">
      <div className="chart-card-header">
        <div>
          <h4>Lookup Latency Across Scales</h4>
          <p>{scaleMode === "log" ? "Logarithmic" : "Linear"} scale · lower is faster</p>
        </div>
        <ScaleModeToggle
          mode={scaleMode}
          onChange={setScaleMode}
          label="Lookup latency chart scale"
        />
      </div>

      <div className="chart-legend">
        <span><i className="swatch swatch-bloom" />Bloom Filter</span>
        <span><i className="swatch swatch-hash" />Hash Set</span>
      </div>

      <div className="chart-stage">
        <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg" role="img" aria-label="Average lookup latency comparison across entry scales">
          <defs>
            <pattern id={patternId} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="6" height="6" fill="#e5e5e5" />
              <line x1="0" y1="0" x2="0" y2="6" stroke="#b3b3b3" strokeWidth="2" />
            </pattern>
          </defs>

          {ticks.map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#efefef"
                  strokeWidth="1"
                />
                <text x={padLeft - 8} y={y + 3.5} textAnchor="end" className="chart-axis-text">
                  {tick === 0 ? "0" : formatMicrosCompact(tick)}
                </text>
              </g>
            );
          })}

          {scales.map((scale, i) => {
            const cx = padLeft + groupW * i + groupW / 2;
            const isSelected = scale.entries === selectedEntries;
            const isHovered = scale.entries === hoveredEntries;

            const bloomNs = scale.bloomFilter.lookup.averageNanoseconds;
            const hashNs = scale.hashSet.lookup.averageNanoseconds;
            const bloomY = getY(bloomNs);
            const hashY = getY(hashNs);
            const bloomH = Math.max(bloomNs > 0 ? 3 : 0, padTop + innerH - bloomY);
            const hashH = Math.max(hashNs > 0 ? 3 : 0, padTop + innerH - hashY);

            return (
              <g
                key={scale.entries}
                className="chart-group"
                tabIndex={0}
                role="button"
                aria-label={`${scale.entries.toLocaleString()} entries: Bloom Filter ${formatMicroseconds(bloomNs)}, Hash Set ${formatMicroseconds(hashNs)}`}
                onClick={() => onSelectScale(scale.entries)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectScale(scale.entries);
                  }
                }}
                onMouseEnter={() => setHoveredEntries(scale.entries)}
                onMouseLeave={() => setHoveredEntries(null)}
                onFocus={() => setHoveredEntries(scale.entries)}
                onBlur={() => setHoveredEntries(null)}
              >
                <rect
                  x={cx - groupW * 0.42}
                  y={padTop - 6}
                  width={groupW * 0.84}
                  height={innerH + 10}
                  rx="10"
                  fill={isSelected ? "#f5f5f5" : isHovered ? "#fafafa" : "transparent"}
                />

                <rect
                  x={cx - barW - barGap / 2}
                  y={padTop + innerH - bloomH}
                  width={barW}
                  height={bloomH}
                  rx="5"
                  fill="#0a0a0a"
                  opacity={isSelected || isHovered ? 1 : 0.8}
                  className="chart-bar"
                />

                <rect
                  x={cx + barGap / 2}
                  y={padTop + innerH - hashH}
                  width={barW}
                  height={hashH}
                  rx="5"
                  fill={`url(#${patternId})`}
                  stroke="#a3a3a3"
                  strokeWidth="1"
                  opacity={isSelected || isHovered ? 1 : 0.82}
                  className="chart-bar"
                />

                <text
                  x={cx - barW / 2 - barGap / 2}
                  y={Math.max(padTop - 4, padTop + innerH - bloomH - 6)}
                  textAnchor="middle"
                  className="chart-value-text"
                >
                  {formatMicrosCompact(bloomNs)}
                </text>
                <text
                  x={cx + barW / 2 + barGap / 2}
                  y={Math.max(padTop - 4, padTop + innerH - hashH - 6)}
                  textAnchor="middle"
                  className="chart-value-text"
                >
                  {formatMicrosCompact(hashNs)}
                </text>

                <text
                  x={cx}
                  y={height - 12}
                  textAnchor="middle"
                  className={isSelected ? "chart-x-label active" : "chart-x-label"}
                >
                  {formatCompactEntries(scale.entries)}
                </text>
              </g>
            );
          })}

          <line
            x1={padLeft}
            y1={padTop + innerH}
            x2={width - padRight}
            y2={padTop + innerH}
            stroke="#d4d4d4"
            strokeWidth="1"
          />
        </svg>

        {hoveredScale && (
          <div
            className="chart-tooltip"
            style={{
              left: `${Math.min(82, Math.max(18, ((padLeft + groupW * hoveredIndex + groupW / 2) / width) * 100))}%`
            }}
          >
            <strong>{hoveredScale.entries.toLocaleString()} entries</strong>
            <div><span>Bloom Filter</span><b>{formatMicroseconds(hoveredScale.bloomFilter.lookup.averageNanoseconds)}</b></div>
            <div><span>Hash Set</span><b>{formatMicroseconds(hoveredScale.hashSet.lookup.averageNanoseconds)}</b></div>
            <div className="tooltip-accent">
              <span>Speedup</span>
              <b>
                {(
                  hoveredScale.bloomFilter.lookup.averageNanoseconds /
                  Math.max(hoveredScale.hashSet.lookup.averageNanoseconds, 0.001)
                ).toFixed(1)}× (Hash Set)
              </b>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function FalsePositiveChart({ scales, selectedEntries, targetRate, absentLookups, onSelectScale }) {
  const [hoveredEntries, setHoveredEntries] = useState(null);

  if (!scales.length) return null;

  const width = 460;
  const height = 228;
  const padLeft = 48;
  const padRight = 18;
  const padTop = 24;
  const padBottom = 36;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const targetPct = targetRate * 100;
  const observedMax = Math.max(...scales.map((s) => s.bloomFilter.falsePositiveRate * 100), targetPct);
  const yMax = Math.max(1.5, Math.ceil((observedMax * 1.35) * 2) / 2);

  const getY = (pct) => padTop + innerH - (pct / yMax) * innerH;
  const ticks = [0, yMax * 0.25, yMax * 0.5, yMax * 0.75, yMax];
  const groupW = innerW / scales.length;
  const barW = Math.min(44, groupW * 0.36);

  const targetY = getY(targetPct);
  const hoveredScale = scales.find((s) => s.entries === hoveredEntries) || null;
  const hoveredIndex = scales.findIndex((s) => s.entries === hoveredEntries);

  return (
    <div className="chart-card">
      <div className="chart-card-header">
        <div>
          <h4>False Positive Rate vs. Target</h4>
          <p>Bloom Filter observed rate across {absentLookups.toLocaleString()} absent lookups</p>
        </div>
        <span className="chart-badge">Target {targetPct.toFixed(2)}%</span>
      </div>

      <div className="chart-legend">
        <span><i className="swatch swatch-bloom" />Bloom Filter</span>
        <span><i className="swatch swatch-dashed" />Target ({targetPct.toFixed(2)}%)</span>
        <span><i className="swatch swatch-zero" />Hash Set (0.00%)</span>
      </div>

      <div className="chart-stage">
        <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg" role="img" aria-label="False positive rate compared to target rate">
          {ticks.map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#efefef"
                  strokeWidth="1"
                />
                <text x={padLeft - 8} y={y + 3.5} textAnchor="end" className="chart-axis-text">
                  {tick.toFixed(2)}%
                </text>
              </g>
            );
          })}

          {scales.map((scale, i) => {
            const cx = padLeft + groupW * i + groupW / 2;
            const isSelected = scale.entries === selectedEntries;
            const isHovered = scale.entries === hoveredEntries;
            const ratePct = scale.bloomFilter.falsePositiveRate * 100;
            const barY = getY(ratePct);
            const barH = Math.max(ratePct > 0 ? 4 : 0, padTop + innerH - barY);

            return (
              <g
                key={scale.entries}
                className="chart-group"
                tabIndex={0}
                role="button"
                aria-label={`${scale.entries.toLocaleString()} entries: Bloom Filter ${ratePct.toFixed(2)}% (${scale.bloomFilter.falsePositives} of ${absentLookups})`}
                onClick={() => onSelectScale(scale.entries)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectScale(scale.entries);
                  }
                }}
                onMouseEnter={() => setHoveredEntries(scale.entries)}
                onMouseLeave={() => setHoveredEntries(null)}
                onFocus={() => setHoveredEntries(scale.entries)}
                onBlur={() => setHoveredEntries(null)}
              >
                <rect
                  x={cx - groupW * 0.42}
                  y={padTop - 8}
                  width={groupW * 0.84}
                  height={innerH + 12}
                  rx="10"
                  fill={isSelected ? "#f5f5f5" : isHovered ? "#fafafa" : "transparent"}
                />

                <rect
                  x={cx - barW / 2}
                  y={barY}
                  width={barW}
                  height={barH}
                  rx="6"
                  fill="#0a0a0a"
                  opacity={isSelected || isHovered ? 1 : 0.78}
                  className="chart-bar"
                />

                <circle
                  cx={cx + barW / 2 + 8}
                  cy={padTop + innerH}
                  r="3.5"
                  fill="#ffffff"
                  stroke="#737373"
                  strokeWidth="1.5"
                />

                <text
                  x={cx}
                  y={Math.min(targetY, barY) - 7}
                  textAnchor="middle"
                  className="chart-value-text"
                >
                  {ratePct.toFixed(2)}%
                </text>

                <text
                  x={cx}
                  y={height - 11}
                  textAnchor="middle"
                  className={isSelected ? "chart-x-label active" : "chart-x-label"}
                >
                  {formatCompactEntries(scale.entries)}
                </text>
              </g>
            );
          })}

          <line
            x1={padLeft}
            y1={targetY}
            x2={width - padRight}
            y2={targetY}
            stroke="#525252"
            strokeWidth="1.5"
            strokeDasharray="5 4"
          />

          <line
            x1={padLeft}
            y1={padTop + innerH}
            x2={width - padRight}
            y2={padTop + innerH}
            stroke="#d4d4d4"
            strokeWidth="1"
          />
        </svg>

        {hoveredScale && (
          <div
            className="chart-tooltip"
            style={{
              left: `${Math.min(82, Math.max(18, ((padLeft + groupW * hoveredIndex + groupW / 2) / width) * 100))}%`
            }}
          >
            <strong>{hoveredScale.entries.toLocaleString()} entries</strong>
            <div>
              <span>Bloom Filter</span>
              <b>
                {hoveredScale.bloomFilter.falsePositives}/{absentLookups} (
                {(hoveredScale.bloomFilter.falsePositiveRate * 100).toFixed(2)}%)
              </b>
            </div>
            <div>
              <span>Hash Set</span>
              <b>
                {hoveredScale.hashSet.falsePositives}/{absentLookups} (0.00%)
              </b>
            </div>
            <div>
              <span>False Negatives</span>
              <b>{hoveredScale.bloomFilter.falseNegatives} / {hoveredScale.hashSet.falseNegatives}</b>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ActiveScaleBreakdownChart({ scale, formatBytes, formatMicroseconds }) {
  const bloomBytes = scale.bloomFilter.bitArrayBytes;
  const hashBytes = scale.hashSet.heapBytes;
  const maxBytes = Math.max(bloomBytes, hashBytes, 1);

  const bloomNs = scale.bloomFilter.lookup.averageNanoseconds;
  const hashNs = scale.hashSet.lookup.averageNanoseconds;
  const maxNs = Math.max(bloomNs, hashNs, 1);

  const memRatio = hashBytes / Math.max(bloomBytes, 1);
  const speedRatio = bloomNs / Math.max(hashNs, 0.001);

  return (
    <div className="chart-card">
      <div className="chart-card-header">
        <div>
          <h4>Direct Ratio Breakdown</h4>
          <p>Head-to-head at {scale.entries.toLocaleString()} entries</p>
        </div>
        <span className="chart-badge">{formatCompactEntries(scale.entries)} scale</span>
      </div>

      <div className="ratio-section">
        <div className="ratio-heading">
          <span>Memory Footprint</span>
          <strong>Bloom {memRatio.toFixed(1)}× smaller</strong>
        </div>

        <div className="ratio-row">
          <div className="ratio-meta">
            <span>Bloom Filter</span>
            <strong>{formatBytes(bloomBytes)}</strong>
          </div>
          <div className="ratio-track">
            <div
              className="ratio-fill bloom"
              style={{ width: `${Math.max(2, (bloomBytes / maxBytes) * 100)}%` }}
            />
          </div>
        </div>

        <div className="ratio-row">
          <div className="ratio-meta">
            <span>Hash Set</span>
            <strong>{formatBytes(hashBytes)}</strong>
          </div>
          <div className="ratio-track">
            <div
              className="ratio-fill hash"
              style={{ width: `${Math.max(2, (hashBytes / maxBytes) * 100)}%` }}
            />
          </div>
        </div>
      </div>

      <div className="ratio-divider" />

      <div className="ratio-section">
        <div className="ratio-heading">
          <span>Average Lookup Speed</span>
          <strong>Hash Set {speedRatio.toFixed(1)}× faster</strong>
        </div>

        <div className="ratio-row">
          <div className="ratio-meta">
            <span>Bloom Filter</span>
            <strong>{formatMicroseconds(bloomNs)}</strong>
          </div>
          <div className="ratio-track">
            <div
              className="ratio-fill bloom"
              style={{ width: `${Math.max(2, (bloomNs / maxNs) * 100)}%` }}
            />
          </div>
        </div>

        <div className="ratio-row">
          <div className="ratio-meta">
            <span>Hash Set</span>
            <strong>{formatMicroseconds(hashNs)}</strong>
          </div>
          <div className="ratio-track">
            <div
              className="ratio-fill hash"
              style={{ width: `${Math.max(2, (hashNs / maxNs) * 100)}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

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
      <AsciiWaveBackground />
      <main className="dashboard">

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

        {activeSection === "checker" && (
          <section className="checker">
            <div className="user-icon" aria-hidden="true">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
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
                {loading ? "Checking..." : "Check & Register"}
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
<div className="benchmark-scale-navigation" aria-label="Benchmark scale">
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
                  <div className="highlight-card-copy">
                    <span>Memory Saved with Bloom Filter</span>
                    <strong>
                      {activeScale.comparison.memorySavedPercentage.toFixed(2)}%
                    </strong>
                    <small>
                      {formatBytes(
                        activeScale.hashSet.heapBytes -
                          activeScale.bloomFilter.bitArrayBytes
                      )}{" "}
                      saved · Bit array vs. Hash Set heap growth at{" "}
                      {activeScale.entries.toLocaleString()} entries
                    </small>
                  </div>
                  <SavingsRing
                    percentage={activeScale.comparison.memorySavedPercentage}
                    ratio={
                      activeScale.hashSet.heapBytes /
                      Math.max(activeScale.bloomFilter.bitArrayBytes, 1)
                    }
                  />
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

                <h3>Visual Comparison</h3>
                <p className="chart-section-hint">
                  Hover or focus any group for exact numbers, or click to switch the active entry scale.
                </p>

                <div className="charts-grid">
                  <MemoryScalingChart
                    scales={benchmarkScales}
                    selectedEntries={activeScale.entries}
                    onSelectScale={setSelectedScaleEntries}
                    formatBytes={formatBytes}
                  />

                  <LookupLatencyChart
                    scales={benchmarkScales}
                    selectedEntries={activeScale.entries}
                    onSelectScale={setSelectedScaleEntries}
                    formatMicroseconds={formatMicroseconds}
                  />

                  <FalsePositiveChart
                    scales={benchmarkScales}
                    selectedEntries={activeScale.entries}
                    targetRate={benchmark.configuration.targetFalsePositiveRate}
                    absentLookups={benchmark.configuration.absentLookups}
                    onSelectScale={setSelectedScaleEntries}
                  />

                  <ActiveScaleBreakdownChart
                    scale={activeScale}
                    formatBytes={formatBytes}
                    formatMicroseconds={formatMicroseconds}
                  />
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
