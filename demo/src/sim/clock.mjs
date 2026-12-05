/**
 * Create a deterministic simulation clock tracking monotonic run time and per-layer time.
 */
export function createClock() {
  return {
    t: 0,
    layerT: 0,
  };
}

/**
 * Advance simulation clock with dt clamped to [0, maxDt]; invalid/negative dt is ignored.
 */
export function stepClock(clock, rawDt, maxDt = 0.05) {
  if (!Number.isFinite(rawDt) || rawDt <= 0) {
    return 0;
  }
  const dt = Math.min(rawDt, maxDt);
  clock.t += dt;
  clock.layerT += dt;
  return dt;
}

/**
 * Reset per-layer clock on layer transitions while preserving monotonic total clock t.
 */
export function resetLayerClock(clock) {
  clock.layerT = 0;
}
