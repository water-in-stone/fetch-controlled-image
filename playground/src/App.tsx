import React, { useState, useRef, useCallback, useEffect } from "react";
import { FetchControlledImage } from "../../index";

const IMAGE_BASE_URL = "http://127.0.0.1:3456/images";
const COUNT_OPTIONS = [96];
const MODE_OPTIONS = [
  { value: "fetch", label: "FetchControlledImage" },
  { value: "native", label: "Native <img>" },
] as const;

type Mode = (typeof MODE_OPTIONS)[number]["value"];

const COLUMNS = 4;
const ROW_HEIGHT = 220; // px per row (including gap)
const GAP = 16;
const BUFFER_ROWS = 2; // extra rows rendered above/below viewport

/** Files are named 3.jpg, 6.jpg, …, 300.jpg */
function getImageUrls(count: number): string[] {
  return Array.from(
    { length: count },
    (_, i) => `${IMAGE_BASE_URL}/${(i + 1) * 3}.jpg`
  );
}

function App() {
  const [count, setCount] = useState(96);
  const [mode, setMode] = useState<Mode>("fetch");
  const [renderKey, setRenderKey] = useState(0);

  const handleCountChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setCount(Number(e.target.value));
    setRenderKey(k => k + 1);
  };

  const handleModeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setMode(e.target.value as Mode);
    setRenderKey(k => k + 1);
  };

  const urls = getImageUrls(count);

  return (
    <div className="app">
      <header className="header">
        <h1>FetchControlledImage Playground</h1>
        <p>
          Virtual list demo — scroll quickly to see how{" "}
          <strong>FetchControlledImage</strong> aborts off-screen requests while
          native <strong>&lt;img&gt;</strong> keeps them queued
        </p>
      </header>

      <div className="controls">
        <div className="control-group">
          <label htmlFor="mode-select">Loading Mode</label>
          <select id="mode-select" value={mode} onChange={handleModeChange}>
            {MODE_OPTIONS.map(o => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        <button className="reset-btn" onClick={() => setRenderKey(k => k + 1)}>
          Reload
        </button>
      </div>

      <VirtualImageGrid key={renderKey} urls={urls} mode={mode} />
    </div>
  );
}

/* ------------------------------------------------------------------ */

interface VirtualImageGridProps {
  urls: string[];
  mode: Mode;
}

function VirtualImageGrid({ urls, mode }: VirtualImageGridProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [containerHeight, setContainerHeight] = useState(600);

  // Stats
  const startTime = useRef(performance.now());
  const loadedSet = useRef(new Set<string>());
  const [loaded, setLoaded] = useState(0);
  const [totalTime, setTotalTime] = useState<number | null>(null);

  // Track which items are currently mounted (for abort counting)
  const prevMountedRef = useRef(new Set<number>());
  const [aborted, setAborted] = useState(0);
  const abortedCount = useRef(0);

  useEffect(() => {
    startTime.current = performance.now();
    loadedSet.current = new Set();
    abortedCount.current = 0;
    setLoaded(0);
    setTotalTime(null);
    setAborted(0);
  }, []);

  // Measure container height on mount & resize
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      setContainerHeight(entry.contentRect.height);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const handleScroll = useCallback(() => {
    const el = containerRef.current;
    if (el) setScrollTop(el.scrollTop);
  }, []);

  const handleImageLoaded = useCallback(
    (src: string) => {
      if (loadedSet.current.has(src)) return;
      loadedSet.current.add(src);
      const count = loadedSet.current.size;
      setLoaded(count);
      if (count === urls.length) {
        setTotalTime(performance.now() - startTime.current);
      }
    },
    [urls.length]
  );

  // Virtual list calculation
  const totalRows = Math.ceil(urls.length / COLUMNS);
  const totalHeight = totalRows * ROW_HEIGHT;

  const startRow = Math.max(
    0,
    Math.floor(scrollTop / ROW_HEIGHT) - BUFFER_ROWS
  );
  const endRow = Math.min(
    totalRows,
    Math.ceil((scrollTop + containerHeight) / ROW_HEIGHT) + BUFFER_ROWS
  );

  // Build visible items
  const visibleItems: {
    index: number;
    url: string;
    row: number;
    col: number;
  }[] = [];
  for (let row = startRow; row < endRow; row++) {
    for (let col = 0; col < COLUMNS; col++) {
      const index = row * COLUMNS + col;
      if (index < urls.length) {
        visibleItems.push({ index, url: urls[index], row, col });
      }
    }
  }

  // Track aborts: items that were mounted (loading) but got unmounted
  const currentMounted = new Set(visibleItems.map(v => v.index));
  useEffect(() => {
    const prev = prevMountedRef.current;
    for (const idx of prev) {
      if (!currentMounted.has(idx) && !loadedSet.current.has(urls[idx])) {
        abortedCount.current += 1;
      }
    }
    setAborted(abortedCount.current);
    prevMountedRef.current = currentMounted;
  });

  const progress =
    urls.length > 0 ? Math.round((loaded / urls.length) * 100) : 0;

  return (
    <>
      <div className="stats">
        <div className="stat-card">
          <h3>Mode</h3>
          <div className="stat-value" style={{ fontSize: 16 }}>
            {mode === "fetch" ? "FetchControlledImage" : "Native <img>"}
          </div>
        </div>
        <div className="stat-card">
          <h3>Progress</h3>
          <div className="stat-value">
            {loaded} / {urls.length}
          </div>
          <div className="progress-bar-track">
            <div
              className="progress-bar-fill"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
        <div className="stat-card">
          <h3>Aborted</h3>
          <div
            className="stat-value"
            style={{ color: aborted > 0 ? "#e74c3c" : "#999" }}
          >
            {aborted}
          </div>
        </div>
      </div>

      <div className="tip-banner">
        Scroll quickly to the bottom, then back up — compare how each mode
        handles the queued requests!
      </div>

      <div
        className="virtual-container"
        ref={containerRef}
        onScroll={handleScroll}
      >
        <div className="virtual-inner" style={{ height: totalHeight }}>
          {visibleItems.map(({ index, url, row, col }) => (
            <div
              key={url}
              className="virtual-item"
              style={{
                position: "absolute",
                top: row * ROW_HEIGHT,
                left: `calc(${(col / COLUMNS) * 100}% + ${GAP / 2}px)`,
                width: `calc(${100 / COLUMNS}% - ${GAP}px)`,
                height: ROW_HEIGHT - GAP,
              }}
            >
              {mode === "fetch" ? (
                <FetchControlledImage
                  src={url}
                  alt={`Image ${index + 1}`}
                  onLoad={() => handleImageLoaded(url)}
                />
              ) : (
                <NativeImage
                  src={url}
                  onLoaded={() => handleImageLoaded(url)}
                />
              )}
              <div className="image-index">#{index + 1}</div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */

interface NativeImageProps {
  src: string;
  onLoaded: () => void;
}

function NativeImage({ src, onLoaded }: NativeImageProps) {
  const called = useRef(false);

  const handleLoad = useCallback(() => {
    if (!called.current) {
      called.current = true;
      onLoaded();
    }
  }, [onLoaded]);

  return <img src={src} alt="" onLoad={handleLoad} />;
}

export default App;
