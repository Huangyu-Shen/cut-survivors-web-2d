// The frame recorder: only real play counts, pauses and a hidden page never
// become a long frame, and a minute keeps the game's own clock and floor.
import { describe, expect, it } from 'vitest';
import { createPerfMonitor, type FrameSample } from '../../../src/app/perf';

const CONFIG = {
  text_refresh_seconds: 0.5,
  hitch_ms: 30,
  worst_segment_seconds: 10,
  refresh_rates: [60, 75, 90, 120, 144, 165, 240],
};

/** Shorthand for one frame with everything that does not matter here at rest. */
function frame(now: number, overrides: Partial<FrameSample> = {}): FrameSample {
  return { now, gameSeconds: now, playing: true, enemies: 0, layer: '青竹坞', boss: false, ...overrides };
}

/** Feeds `gaps` frame intervals at `hz`, the first frame sitting exactly on `from`. */
function at(perf: ReturnType<typeof createPerfMonitor>, from: number, gaps: number, hz: number, overrides: (index: number) => Partial<FrameSample> = () => ({})) {
  for (let i = 0; i <= gaps; i++) perf.sample(frame(from + i / hz, overrides(i)));
}

describe('perf monitor', () => {
  it('counts a steady 60 Hz run and estimates the screen rate', () => {
    const perf = createPerfMonitor(CONFIG);
    perf.setEnabled(true, 0);
    at(perf, 0, 600, 60);
    const summary = perf.summary()!;
    expect(summary.frames).toBe(600);
    expect(summary.recordedSeconds).toBeCloseTo(10, 5);
    expect(summary.averageFps).toBeCloseTo(60, 3);
    expect(summary.estimatedHz).toBe(60);
    expect(summary.longestGapMs).toBeCloseTo(16.7, 1);
    expect(summary.hitches).toBe(0);
    expect(summary.startedAt).toBe(0);
  });

  it('estimates a 144 Hz screen from the frame gaps', () => {
    const perf = createPerfMonitor(CONFIG);
    perf.setEnabled(true, 0);
    at(perf, 0, 720, 144);
    expect(perf.summary()!.estimatedHz).toBe(144);
  });

  it('leaves a five-minute pause out of the average and the longest gap', () => {
    const perf = createPerfMonitor(CONFIG);
    perf.setEnabled(true, 0);
    at(perf, 0, 60, 60);
    // The screen keeps painting while the game is paused, but no frame is play.
    for (let second = 1; second <= 300; second++) perf.sample(frame(1 + second, { playing: false }));
    at(perf, 301, 600, 60);
    const summary = perf.summary()!;
    expect(summary.averageFps).toBeCloseTo(60, 1);
    expect(summary.longestGapMs).toBeCloseTo(16.7, 1);
    expect(summary.hitches).toBe(0);
  });

  it('forgets the last frame when the page is hidden, so coming back is not one long frame', () => {
    const perf = createPerfMonitor(CONFIG);
    perf.setEnabled(true, 0);
    at(perf, 0, 10, 60);
    perf.invalidate();
    perf.sample(frame(65));
    at(perf, 65, 10, 60);
    expect(perf.summary()!.longestGapMs).toBeCloseTo(16.7, 1);
  });

  it('records nothing while the monitor is off', () => {
    const perf = createPerfMonitor(CONFIG);
    at(perf, 0, 120, 60);
    expect(perf.summary()).toBeNull();
    expect(perf.displayFps()).toBeNull();
  });

  it('keeps what was recorded when the monitor is turned off mid-run', () => {
    const perf = createPerfMonitor(CONFIG);
    perf.setEnabled(true, 40);
    at(perf, 40, 300, 60);
    perf.setEnabled(false, 45);
    at(perf, 45, 300, 60);
    const summary = perf.summary()!;
    expect(summary.frames).toBe(300);
    expect(summary.startedAt, 'a mid-run start keeps the game time it began at').toBe(40);
    expect(perf.displayFps()).toBeNull();
  });

  it('buckets by game minute with the floor, the boss flag and the enemy peak', () => {
    const perf = createPerfMonitor(CONFIG);
    perf.setEnabled(true, 0);
    at(perf, 0, 7140, 60, index => ({
      gameSeconds: index / 60,
      enemies: index <= 3600 ? 120 : 400,
      layer: index / 60 < 60 ? '青竹坞' : '第二层',
      boss: index / 60 >= 60,
    }));
    const summary = perf.summary()!;
    expect(summary.minutes).toHaveLength(2);
    expect(summary.minutes[0]).toMatchObject({ minute: 0, enemies: 120, layer: '青竹坞', boss: false });
    expect(summary.minutes[0]!.fps).toBeCloseTo(60, 1);
    expect(summary.minutes[0]!.lowestFps).toBeCloseTo(60, 1);
    expect(summary.minutes[1]).toMatchObject({ minute: 1, enemies: 400, layer: '第二层', boss: true });
    expect(summary.minutes[1]!.fps).toBeCloseTo(60, 1);
  });

  it('calls the slowest ten-second stretch the worst, not the whole average', () => {
    const perf = createPerfMonitor(CONFIG);
    perf.setEnabled(true, 0);
    at(perf, 0, 600, 60);
    at(perf, 10, 300, 30);
    const summary = perf.summary()!;
    expect(summary.averageFps).toBeCloseTo(45, 0);
    expect(summary.worstFps).toBeCloseTo(30, 0);
  });

  it('leaves a tail shorter than one segment out of the worst stretch', () => {
    const perf = createPerfMonitor(CONFIG);
    perf.setEnabled(true, 0);
    at(perf, 0, 600, 60);
    // One second at five frames is a bad tail, but not a bad ten-second stretch.
    at(perf, 10, 5, 5);
    const summary = perf.summary()!;
    expect(summary.worstFps).toBeCloseTo(60, 0);
    expect(summary.averageFps).toBeLessThan(60);
  });

  it('refreshes the corner readout every half second and hides it when off', () => {
    const perf = createPerfMonitor(CONFIG);
    perf.setEnabled(true, 0);
    at(perf, 0, 15, 60);
    expect(perf.displayFps(), 'no readout before the first half second').toBeNull();
    at(perf, 0.25, 15, 60);
    expect(perf.displayFps()).toBeCloseTo(60, 1);
    perf.setEnabled(false, 1);
    expect(perf.displayFps()).toBeNull();
  });
});
