// The difficulty table: how strong the enemies of each floor are, and how the strength
// keeps growing once a floor's crowd is at its cap. data/difficulty.json holds the
// numbers; this file checks them when the game starts and names the file and field
// when one is wrong. The rules read it through src/game/difficulty and nowhere else.
import difficultyFile from '../../data/difficulty.json';
import { LAYERS } from './characters';

/** Enemy hit points and damage of one floor, as a multiple of the enemy's own stats. */
export interface LayerBase {
  hp: number;
  damage: number;
}

/** Growth per minute once a floor's crowd has reached its cap (a share of the floor's base). */
export interface RageGrowth {
  hpPerMinute: number;
  damagePerMinute: number;
}

/** How the hidden adjustment reads the player and moves; every field comes from data/difficulty.json. */
export interface AdaptiveTuning {
  /** Seconds between two evaluations. */
  interval: number;
  /** Seconds of play each reading looks back over. */
  window: number;
  /** Seconds at the start of a floor with no evaluation. */
  graceSeconds: number;
  /** Least seconds between two steps toward easier. */
  cooldown: number;
  /** Share of the adjustment kept when a new floor starts. */
  carryOver: number;
  /** Furthest toward easier, as a share (0.2 is a fifth off hit points and damage). */
  easeMax: number;
  /** Furthest toward harder, as a share. */
  pushMax: number;
  maxStepDown: number;
  maxStepUp: number;
  pushStep: number;
  easeThreshold: number;
  easeHold: number;
  relaxThreshold: number;
  relaxHold: number;
  pushThreshold: number;
  pushHold: number;
  /** How far each stat follows the one adjustment (1 is the full share). */
  scaleWeights: { hp: number; damage: number; count: number; rate: number };
  /** Hit points share under which the hero counts as low. */
  lowHpLine: number;
  /** Share of the new reading mixed into the smoothed one each evaluation (0 to 1). */
  smoothing: number;
  /** A signal counts as over its line at this value. */
  signalThresholds: { taken: number; lowHp: number; killLag: number };
  /** How many signals must be over their line before the player counts as struggling. */
  minSignals: number;
  weights: { taken: number; lowHp: number; killLag: number };
  /** Freeze the adjustment while a BOSS fight runs. */
  lockInBoss: boolean;
}

export interface DifficultyTuning {
  /** One entry per floor, in floor order. */
  baseLayers: readonly LayerBase[];
  rage: RageGrowth;
  /** Per floor: [seconds into the floor, multiple of hit points and damage], held after the last point. */
  curve: readonly (readonly (readonly [number, number])[])[];
  adaptive: AdaptiveTuning;
  /** Ceiling on the BOSS hit points multiple once every correction is multiplied together. */
  bossScaleCap: number;
}

const FILE = 'data/difficulty.json';

function positive(row: unknown, key: string, where: string): number {
  const value = (row as Record<string, unknown> | undefined)?.[key];
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error(`${FILE}: ${where}.${key} must be a number above 0`);
  }
  return value;
}

function share(row: unknown, key: string, where: string, allowZero = false): number {
  const value = (row as Record<string, unknown> | undefined)?.[key];
  if (typeof value !== 'number' || !Number.isFinite(value) || value > 1 || (allowZero ? value < 0 : value <= 0)) {
    throw new Error(`${FILE}: ${where}.${key} must be a number ${allowZero ? 'from 0' : 'above 0'} up to 1`);
  }
  return value;
}

function count(row: unknown, key: string, where: string): number {
  const value = positive(row, key, where);
  if (!Number.isInteger(value)) throw new Error(`${FILE}: ${where}.${key} must be a whole number above 0`);
  return value;
}

function readAdaptive(raw: unknown): AdaptiveTuning {
  const w = 'adaptive';
  if (!raw || typeof raw !== 'object') throw new Error(`${FILE}: adaptive is missing`);
  const row = raw as Record<string, unknown>;
  const group = <K extends string>(name: string, keys: readonly K[], read: (r: unknown, k: string, where: string) => number): Record<K, number> => {
    const g = row[name];
    if (!g || typeof g !== 'object') throw new Error(`${FILE}: ${w}.${name} is missing`);
    return Object.fromEntries(keys.map(k => [k, read(g, k, `${w}.${name}`)])) as Record<K, number>;
  };
  const tuning: AdaptiveTuning = {
    interval: positive(row, 'interval', w),
    window: positive(row, 'window', w),
    graceSeconds: positive(row, 'graceSeconds', w),
    cooldown: positive(row, 'cooldown', w),
    carryOver: share(row, 'carryOver', w, true),
    easeMax: share(row, 'easeMax', w),
    pushMax: share(row, 'pushMax', w),
    maxStepDown: positive(row, 'maxStepDown', w),
    maxStepUp: positive(row, 'maxStepUp', w),
    pushStep: positive(row, 'pushStep', w),
    easeThreshold: share(row, 'easeThreshold', w),
    easeHold: count(row, 'easeHold', w),
    relaxThreshold: share(row, 'relaxThreshold', w),
    relaxHold: count(row, 'relaxHold', w),
    pushThreshold: share(row, 'pushThreshold', w),
    pushHold: count(row, 'pushHold', w),
    scaleWeights: group('scaleWeights', ['hp', 'damage', 'count', 'rate'], positive),
    lowHpLine: share(row, 'lowHpLine', w),
    smoothing: share(row, 'smoothing', w),
    signalThresholds: group('signalThresholds', ['taken', 'lowHp', 'killLag'], share),
    minSignals: count(row, 'minSignals', w),
    weights: group('weights', ['taken', 'lowHp', 'killLag'], positive),
    lockInBoss: typeof row.lockInBoss === 'boolean' ? row.lockInBoss : (() => { throw new Error(`${FILE}: ${w}.lockInBoss must be true or false`); })(),
  };
  if (tuning.maxStepDown >= tuning.maxStepUp) throw new Error(`${FILE}: ${w}.maxStepDown must be below maxStepUp (easing is slower than winning back)`);
  if (tuning.pushStep > tuning.maxStepDown) throw new Error(`${FILE}: ${w}.pushStep must not exceed maxStepDown (harder is the slowest move)`);
  if (tuning.relaxThreshold >= tuning.easeThreshold) throw new Error(`${FILE}: ${w}.relaxThreshold must be below easeThreshold`);
  if (tuning.pushThreshold > tuning.relaxThreshold) throw new Error(`${FILE}: ${w}.pushThreshold must not exceed relaxThreshold`);
  if (tuning.minSignals > 3) throw new Error(`${FILE}: ${w}.minSignals cannot exceed the 3 signals`);
  if (tuning.easeMax >= 1) throw new Error(`${FILE}: ${w}.easeMax must be below 1`);
  return tuning;
}

function readCurve(raw: unknown, layerCount: number): DifficultyTuning['curve'] {
  if (!Array.isArray(raw) || raw.length !== layerCount) throw new Error(`${FILE}: curve needs one point list per floor (${layerCount})`);
  return raw.map((points, i) => {
    if (!Array.isArray(points) || points.length < 2) throw new Error(`${FILE}: curve[${i}] needs at least 2 points`);
    let last = -1;
    return points.map((p, k) => {
      if (!Array.isArray(p) || p.length !== 2 || typeof p[0] !== 'number' || typeof p[1] !== 'number' || p[1] <= 0 || p[0] < 0) {
        throw new Error(`${FILE}: curve[${i}][${k}] must be [seconds, multiple above 0]`);
      }
      if (p[0] <= last) throw new Error(`${FILE}: curve[${i}] seconds must increase`);
      last = p[0];
      return [p[0], p[1]] as const;
    });
  });
}

/** Checks the table read from data/difficulty.json against the number of floors. */
export function readDifficulty(raw: unknown, layerCount: number): DifficultyTuning {
  const file = raw as { base?: { layers?: unknown }; rage?: unknown; curve?: unknown; adaptive?: unknown; bossScaleCap?: unknown } | null;
  const rows = file?.base?.layers;
  if (!Array.isArray(rows)) throw new Error(`${FILE}: base.layers is missing`);
  if (rows.length !== layerCount) {
    throw new Error(`${FILE}: base.layers has ${rows.length} floors but the game has ${layerCount}`);
  }
  if (!file?.rage || typeof file.rage !== 'object') throw new Error(`${FILE}: rage is missing`);
  return {
    baseLayers: rows.map((row, i) => ({
      hp: positive(row, 'hp', `base.layers[${i}]`),
      damage: positive(row, 'damage', `base.layers[${i}]`),
    })),
    rage: {
      hpPerMinute: positive(file.rage, 'hpPerMinute', 'rage'),
      damagePerMinute: positive(file.rage, 'damagePerMinute', 'rage'),
    },
    curve: readCurve(file.curve, layerCount),
    adaptive: readAdaptive(file.adaptive),
    bossScaleCap: positive(file, 'bossScaleCap', 'root'),
  };
}

export const DIFFICULTY: DifficultyTuning = readDifficulty(difficultyFile, LAYERS.length);
