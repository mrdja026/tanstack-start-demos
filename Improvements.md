**Plan: Streaming Loader & Deferred UI (Finding #1)**
- Subtask 1.1: Restructure `getHeatmapData` into fast + slow segments
  - Description: Split Prisma call so loader fetches only a slim snapshot synchronously (e.g., seed hash + first N rows) while kicking off an async generator/ReadableStream that yields the remaining rows in chunks via `createServerFn`.
  - Acceptance: Loader returns immediately with snapshot + handles referencing a stream promise; `<Await>`-wrapped component receives streamed rows and hydrates progressively.
  - Negative: Loader still awaits the full 10?000-row dataset or returns a single resolved promise; no streaming boundary is introduced.

- Subtask 1.2: Introduce `<Await>`/deferred boundaries in route component
  - Description: Wrap the heatmap + controls in fast vs. slow UI sections using TanStack Router’s `Await`/`defer` pattern, ensuring skeletons render immediately while the heavy Canvas hydrates when stream chunks arrive.
  - Acceptance: Fast summary (title, controls, placeholders) renders without waiting; heatmap subscribes to deferred promise, showing skeleton until chunked data resolves.
  - Negative: Heatmap still blocks the entire route render or shows no loading fallback; `<Await>` unused/ineffective.

- Subtask 1.3: Add streaming test/instrumentation
  - Description: Add a helper test or instrumentation log proving that the loader emits at least two payloads (snapshot + streamed chunks) and document the streaming behavior in code comments.
  - Acceptance: Running the route logs multiple chunk events (or test asserts stream chunks), and documentation explains the streaming flow.
  - Negative: No evidence of multi-chunk emission; comments/tests still imply single fetch.

**Plan: Store Subscription & Tick Loop Optimization (Finding #2)**
- Subtask 2.1: Introduce granular selectors
  - Description: Update components (`HeatmapCanvas`, `SimulatorControls`, fullscreen route) to subscribe only to necessary store slices (matrix, performance, config) instead of entire state.
  - Acceptance: Each component’s `useStore` call targets specific fields, verified via code inspection; renders no longer depend on whole state objects.
  - Negative: Any component still uses `(state) => state` or equivalent all-state selector.

- Subtask 2.2: Memoize derived heatmap data
  - Description: Move matrix?Nivo transformation into a memoized selector or derived hook to avoid rebuilding the full array on every tick.
  - Acceptance: Heatmap data generation runs only when the relevant slice changes; profiler shows reduced renders.
  - Negative: Transformation still runs each tick even if unaffected, causing identical perf issues.

- Subtask 2.3: Gate tick loop restarts on config changes only
  - Description: Adjust the store subscription in `financial-simulator-tick.ts` to listen solely for `config.tickInterval`/`isPaused` changes (e.g., via selector equality check) before restarting timers.
  - Acceptance: Timer restarts happen only when interval or pause state changes; log assertions confirm no restart storms during steady-state ticking.
  - Negative: Timer continues to restart every mutation or still ignores config changes.

**Plan: Heatmap Rendering Efficiency (Finding #3)**
- Subtask 3.1: Align Nivo config with large-data guidance
  - Description: Remove redundant axes, labels, and per-cell tooltips on `ResponsiveHeatMapCanvas`, using minimal chrome and (optional) custom hover overlay outside Canvas.
  - Acceptance: Canvas config disables axes/grid/tooltips per Nivo recommendation; UI still conveys necessary info via alternate UI elements.
  - Negative: Axes/tooltips remain active or user loses all value context (no alternative display).

- Subtask 3.2: Benchmark & validate Canvas performance
  - Description: Run a simple FPS or timing capture before/after config changes, documenting results to prove the optimization.
  - Acceptance: Benchmarks show equal or improved FPS/tick duration; comment or README snippet records the improvement.
  - Negative: No measurement provided; performance regresses.

- Subtask 3.3: Document configuration rationale
  - Description: Add concise comments referencing the Nivo large-dataset guidance to explain why axes/tooltips are disabled, preventing future regression.
  - Acceptance: Code near Canvas config contains a brief comment citing the guidance/source.
  - Negative: Future maintainers lack context; no comment or reference exists.
