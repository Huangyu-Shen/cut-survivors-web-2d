/** The battle clock. UI overlays set paused; the app still renders while frozen. */
export interface RunClock {
  /** Active play seconds, advanced only by tickClock while not paused. */
  elapsed: number;
  paused: boolean;
}

/** Creates a clock at zero. */
export function createClock(): RunClock {
  return { elapsed: 0, paused: false };
}

/** Adds real simulation time unless a sheet or pause screen owns the clock. */
export function tickClock(clock: RunClock, dt: number): void {
  if (!clock.paused && Number.isFinite(dt) && dt > 0) clock.elapsed += dt;
}
