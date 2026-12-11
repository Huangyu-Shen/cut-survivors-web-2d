// The performance monitor's numbers. Frames are folded into running totals and
// small counters as they arrive, so a long run costs a fixed amount of memory and
// no frame is kept. Only actual play counts: a pause, a sheet or a hidden page is
// a gap in the record, never a frame that was merely slow.
import type { PerfLooks } from '../content';

/** One frame, as the game's loop sees it. */
export interface FrameSample {
  /** Seconds on the app clock. */
  now: number;
  /** Game seconds, the run's own clock. */
  gameSeconds: number;
  /** True only while the battle is really running. */
  playing: boolean;
  /** Enemies on the field at this frame. */
  enemies: number;
  /** The floor's name. */
  layer: string;
  /** True while the floor's BOSS is being fought. */
  boss: boolean;
}

/** One game minute of the record. */
export interface PerfMinute {
  /** Minutes since the run began. */
  minute: number;
  fps: number;
  /** The slowest one-second window in this minute; 0 when the minute never held a full one. */
  lowestFps: number;
  /** The most enemies seen at once in this minute. */
  enemies: number;
  /** The floor played in this minute. */
  layer: string;
  /** Whether the BOSS was fought in this minute. */
  boss: boolean;
}

/** The frames counted since the last `take`. */
export interface PerfSlice {
  fps: number;
  /** The slowest one-second window; the slice's average when it held no full one. */
  lowestFps: number;
  longestMs: number;
  hitches: number;
}

/** Everything the battle report prints about performance. */
export interface PerfSummary {
  /** Game seconds at which recording began; 0 means the run's own start. */
  startedAt: number;
  recordedSeconds: number;
  frames: number;
  averageFps: number;
  /** The lowest average of any full segment; the whole average when shorter. */
  worstFps: number;
  hitches: number;
  /** A frame longer than this many milliseconds counts as a clear hitch. */
  hitchMs: number;
  longestGapMs: number;
  /** The screen rate the frame gaps point at, snapped to a common one; 0 with no frames. */
  estimatedHz: number;
  minutes: PerfMinute[];
}

export interface PerfMonitor {
  /** Feeds one frame; call every frame, before any frozen return. */
  sample(frame: FrameSample): void;
  /** Forgets the last frame time, so a hidden page is not one long frame. */
  invalidate(): void;
  /** Starts a fresh record for a new run. */
  reset(): void;
  /** Turns recording on or off; enabling mid-run remembers when it began. */
  setEnabled(on: boolean, gameSeconds: number): void;
  /** The corner readout, or null while the monitor is off. */
  displayFps(): number | null;
  /** Hands over and clears the frames counted since the last call; null when none were. */
  take(): PerfSlice | null;
  /** The whole record, or null when no frame was ever counted. */
  summary(): PerfSummary | null;
}

/** A game minute is a minute of play, so the bucket width is fixed. */
const MINUTE_SECONDS = 60;
/** Gap bins are half a millisecond wide, capping absurd gaps at one second. */
const BIN_MS = 0.5;
const MAX_BIN = 2000;

interface MinuteBucket {
  minute: number;
  frames: number;
  seconds: number;
  lowestFps: number;
  enemies: number;
  layer: string;
  boss: boolean;
}

/** @example const perf = createPerfMonitor(STATS_VIEW.perf); */
export function createPerfMonitor(config: PerfLooks): PerfMonitor {
  let enabled = false;
  let startedAt: number | null = null;
  let last: number | undefined;
  let lastPlaying = false;

  let frames = 0, seconds = 0, longestMs = 0, hitches = 0;
  // Gap counts by half-millisecond bin, for the refresh-rate estimate.
  const gaps = new Map<number, number>();
  let gapTotal = 0;

  // The stretch whose average may be called the worst.
  let segmentSeconds = 0, segmentFrames = 0;
  let worstFps = Infinity;

  // The one-second window that supplies each minute's lowest readout.
  let secondSeconds = 0, secondFrames = 0;

  // The corner readout.
  let shownFps: number | null = null;
  let windowSeconds = 0, windowFrames = 0;

  const minutes: MinuteBucket[] = [];

  // The stretch the run recorder takes at each of its points.
  let sliceSeconds = 0, sliceFrames = 0, sliceLow = Infinity, sliceLongest = 0, sliceHitches = 0;

  function clearSlice(): void {
    sliceSeconds = 0; sliceFrames = 0; sliceLow = Infinity; sliceLongest = 0; sliceHitches = 0;
  }

  function bucket(gameSeconds: number): MinuteBucket {
    const minute = Math.floor(gameSeconds / MINUTE_SECONDS);
    const current = minutes[minutes.length - 1];
    if (current && current.minute === minute) return current;
    const fresh: MinuteBucket = { minute, frames: 0, seconds: 0, lowestFps: 0, enemies: 0, layer: '', boss: false };
    minutes.push(fresh);
    return fresh;
  }

  function count(gap: number, frame: FrameSample): void {
    const ms = gap * 1000;
    frames++;
    seconds += gap;
    if (ms > longestMs) longestMs = ms;
    if (ms >= config.hitch_ms) { hitches++; sliceHitches++; }
    sliceSeconds += gap;
    sliceFrames++;
    if (ms > sliceLongest) sliceLongest = ms;
    const bin = Math.min(MAX_BIN, Math.round(ms / BIN_MS));
    gaps.set(bin, (gaps.get(bin) ?? 0) + 1);
    gapTotal++;

    segmentSeconds += gap;
    segmentFrames++;
    if (segmentSeconds >= config.worst_segment_seconds) {
      worstFps = Math.min(worstFps, segmentFrames / segmentSeconds);
      segmentSeconds = 0;
      segmentFrames = 0;
    }

    const minute = bucket(frame.gameSeconds);
    minute.frames++;
    minute.seconds += gap;
    if (frame.enemies > minute.enemies) minute.enemies = frame.enemies;
    minute.layer = frame.layer;
    if (frame.boss) minute.boss = true;

    secondSeconds += gap;
    secondFrames++;
    if (secondSeconds >= 1) {
      const fps = secondFrames / secondSeconds;
      minute.lowestFps = minute.lowestFps === 0 ? fps : Math.min(minute.lowestFps, fps);
      sliceLow = Math.min(sliceLow, fps);
      secondSeconds = 0;
      secondFrames = 0;
    }

    windowSeconds += gap;
    windowFrames++;
    if (windowSeconds >= config.text_refresh_seconds) {
      shownFps = windowFrames / windowSeconds;
      windowSeconds = 0;
      windowFrames = 0;
    }
  }

  /** The gap at the given share of counted frames, in milliseconds. */
  function percentileMs(share: number): number {
    const want = Math.ceil(gapTotal * share);
    let seen = 0;
    for (const bin of [...gaps.keys()].sort((a, b) => a - b)) {
      seen += gaps.get(bin)!;
      if (seen >= want) return bin * BIN_MS;
    }
    return 0;
  }

  /** The common screen rate closest to the measured one. */
  function nearestRate(hz: number): number {
    let best = config.refresh_rates[0]!;
    for (const rate of config.refresh_rates) if (Math.abs(rate - hz) < Math.abs(best - hz)) best = rate;
    return best;
  }

  return {
    sample(frame) {
      if (!enabled) { last = undefined; return; }
      // Both the last frame and this one must be real play, so a pause is a gap.
      if (last === undefined || !lastPlaying || !frame.playing) {
        last = frame.now;
        lastPlaying = frame.playing;
        // A one-second window never spans a pause either.
        secondSeconds = 0;
        secondFrames = 0;
        return;
      }
      const gap = frame.now - last;
      last = frame.now;
      if (!(gap > 0) || !Number.isFinite(gap)) return;
      count(gap, frame);
    },
    invalidate() {
      last = undefined;
      lastPlaying = false;
      secondSeconds = 0;
      secondFrames = 0;
    },
    reset() {
      enabled = false;
      startedAt = null;
      last = undefined;
      lastPlaying = false;
      frames = 0; seconds = 0; longestMs = 0; hitches = 0;
      gaps.clear();
      gapTotal = 0;
      segmentSeconds = 0; segmentFrames = 0;
      worstFps = Infinity;
      secondSeconds = 0; secondFrames = 0;
      shownFps = null;
      windowSeconds = 0; windowFrames = 0;
      minutes.length = 0;
      clearSlice();
    },
    setEnabled(on, gameSeconds) {
      enabled = on;
      last = undefined;
      lastPlaying = false;
      secondSeconds = 0;
      secondFrames = 0;
      windowSeconds = 0;
      windowFrames = 0;
      shownFps = null;
      if (on && startedAt === null) startedAt = gameSeconds;
    },
    displayFps() {
      return enabled ? shownFps : null;
    },
    take() {
      if (sliceFrames === 0 || sliceSeconds <= 0) return null;
      const fps = sliceFrames / sliceSeconds;
      const slice = { fps, lowestFps: Number.isFinite(sliceLow) ? sliceLow : fps, longestMs: sliceLongest, hitches: sliceHitches };
      clearSlice();
      return slice;
    },
    summary() {
      if (frames === 0) return null;
      const averageFps = seconds > 0 ? frames / seconds : 0;
      // Only a stretch that ran the full segment length may be called the worst;
      // a short tail would otherwise report a low nobody actually played through.
      const fastGap = percentileMs(0.05);
      return {
        startedAt: startedAt ?? 0,
        recordedSeconds: seconds,
        frames,
        averageFps,
        worstFps: Number.isFinite(worstFps) ? worstFps : averageFps,
        hitches,
        hitchMs: config.hitch_ms,
        longestGapMs: longestMs,
        estimatedHz: fastGap > 0 ? nearestRate(1000 / fastGap) : 0,
        minutes: minutes.map(minute => ({
          minute: minute.minute,
          fps: minute.seconds > 0 ? minute.frames / minute.seconds : 0,
          lowestFps: minute.lowestFps,
          enemies: minute.enemies,
          layer: minute.layer,
          boss: minute.boss,
        })),
      };
    },
  };
}
