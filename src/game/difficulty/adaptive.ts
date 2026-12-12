// The hidden adjustment: reads how the player is doing and slides one number between
// "easier" (below 0) and "a little harder" (above 0). The player never sees it. Every
// threshold, step and hold count comes from data/difficulty.json (`AdaptiveTuning`).
// It only writes `run.difficulty`; the rest of the game reads it through `difficultyScale`.
import type { AdaptiveTuning } from '../../content';
import { layerTime, type Run } from '../world/run';

/** Which end of the adjustment a balance run is held at. Real play never sets it. */
export type DifficultyPin = 'ease' | 'push' | 'base';

/** Running totals at one evaluation, so a reading is the change between two of them. */
interface Snapshot {
  t: number;
  damageTaken: number;
  lowHpTime: number;
  kills: number;
  spawned: number;
}

export interface DifficultyState {
  /** The adjustment: from -easeMax (easier) to +pushMax (a little harder); 0 is the base curve. */
  level: number;
  /** Smoothed struggle reading, 0 to 1. */
  strain: number;
  easeStreak: number;
  relaxStreak: number;
  pushStreak: number;
  lastEaseAt: number;
  nextEvalAt: number;
  /** Seconds the hero has spent under the low line, summed over the run. */
  lowHpTime: number;
  layerIndex: number;
  snaps: Snapshot[];
  pin: DifficultyPin | null;
}

/** The level a pin holds the run at. */
export function pinnedLevel(pin: DifficultyPin, tuning: AdaptiveTuning): number {
  return pin === 'ease' ? -tuning.easeMax : pin === 'push' ? tuning.pushMax : 0;
}

export function createDifficultyState(tuning: AdaptiveTuning | null, pin: DifficultyPin | null): DifficultyState {
  return {
    level: tuning && pin ? pinnedLevel(pin, tuning) : 0,
    strain: 0, easeStreak: 0, relaxStreak: 0, pushStreak: 0,
    lastEaseAt: Number.NEGATIVE_INFINITY, nextEvalAt: 0, lowHpTime: 0,
    layerIndex: 0, snaps: [], pin,
  };
}

/** What one reading says about the player over the window. Pure. */
export function readSignals(from: Snapshot, to: Snapshot, maxHp: number): { taken: number; lowHp: number; killLag: number } {
  const span = Math.max(to.t - from.t, 1e-9);
  const spawned = to.spawned - from.spawned;
  return {
    taken: Math.min(1, (to.damageTaken - from.damageTaken) / Math.max(maxHp, 1e-9)),
    lowHp: Math.min(1, (to.lowHpTime - from.lowHpTime) / span),
    killLag: spawned > 0 ? Math.min(1, Math.max(0, 1 - (to.kills - from.kills) / spawned)) : 0,
  };
}

/**
 * The raw struggle reading of one window: the weighted signals, but only when at least
 * `minSignals` of them are over their lines. Hits taken while the kills keep up are not struggle.
 */
export function strainOf(signals: { taken: number; lowHp: number; killLag: number }, tuning: AdaptiveTuning): number {
  const over = (['taken', 'lowHp', 'killLag'] as const).filter(k => signals[k] >= tuning.signalThresholds[k]).length;
  if (over < tuning.minSignals) return 0;
  const w = tuning.weights;
  const total = w.taken + w.lowHp + w.killLag;
  return (w.taken * signals.taken + w.lowHp * signals.lowHp + w.killLag * signals.killLag) / total;
}

/**
 * Advances the adjustment by one step. Called once per step from the record phase, after
 * kills and damage are in; a new level takes effect from the next step's spawns.
 */
export function stepDifficulty(run: Run, dt: number): void {
  const tuning = run.difficultyTuning?.adaptive;
  const state = run.difficulty;
  if (!tuning || state.pin) return;
  if (run.phase !== 'field') return; // frozen for the whole BOSS fight and between floors

  if (state.layerIndex !== run.layerIndex) {
    state.layerIndex = run.layerIndex;
    state.level *= tuning.carryOver;
    state.strain = 0;
    state.easeStreak = state.relaxStreak = state.pushStreak = 0;
    state.snaps = [];
    state.nextEvalAt = 0;
  }
  if (run.player.hp / Math.max(run.player.maxHp, 1e-9) < tuning.lowHpLine) state.lowHpTime += dt;
  if (layerTime(run) < tuning.graceSeconds || run.t < state.nextEvalAt) return;
  state.nextEvalAt = run.t + tuning.interval;

  const now: Snapshot = {
    t: run.t, damageTaken: run.telemetry.damageTaken, lowHpTime: state.lowHpTime,
    kills: run.kills, spawned: run.enemies.spawned,
  };
  state.snaps.push(now);
  while (state.snaps.length > 2 && state.snaps[1]!.t <= run.t - tuning.window) state.snaps.shift();
  const oldest = state.snaps[0]!;
  if (now.t - oldest.t < tuning.window * tuning.minHistoryShare) return; // not enough history to judge

  const signals = readSignals(oldest, now, run.player.maxHp);
  state.strain += tuning.smoothing * (strainOf(signals, tuning) - state.strain);

  state.easeStreak = state.strain >= tuning.easeThreshold ? state.easeStreak + 1 : 0;
  state.relaxStreak = state.strain <= tuning.relaxThreshold ? state.relaxStreak + 1 : 0;
  state.pushStreak = state.strain < tuning.pushThreshold && signals.lowHp === 0 ? state.pushStreak + 1 : 0;

  if (state.easeStreak >= tuning.easeHold && run.t - state.lastEaseAt >= tuning.cooldown && state.level > -tuning.easeMax) {
    state.level = Math.max(-tuning.easeMax, state.level - tuning.maxStepDown);
    state.lastEaseAt = run.t;
    state.pushStreak = 0;
  } else if (state.level < 0 && state.relaxStreak >= tuning.relaxHold) {
    state.level = Math.min(0, state.level + tuning.maxStepUp);
    state.relaxStreak = 0;
  } else if (state.level >= 0 && state.pushStreak >= tuning.pushHold && state.level < tuning.pushMax) {
    state.level = Math.min(tuning.pushMax, state.level + tuning.pushStep);
    state.pushStreak = 0;
  }
  const stat = run.telemetry.layerStats.find(s => s.layerIndex === run.layerIndex);
  if (stat) { stat.difficultyLevel = state.level; stat.difficultyStrain = state.strain; }
}
