// The BOSS table: one row per floor that has a BOSS. Game code receives validated rows.
import bosses from '../../data/bosses.json';
import { MIN_WARNING } from './cards';

/** One warned shape a BOSS move puts down; sizes are in world units, angles in radians. */
export type ShapeDef =
  | { kind: 'circles'; around: 'boss' | 'hero'; count: number; distance: number; radius: number }
  | { kind: 'line'; aim: 'hero' | 'random'; through?: boolean; length: number; halfWidth: number }
  | { kind: 'fan'; aim: 'hero' | 'random'; count: number; step: number; length: number; halfWidth: number }
  | { kind: 'rays'; count: number; length: number; halfWidth: number }
  | { kind: 'refract'; aim: 'hero' | 'random'; legs: number; length: number; bend: number; halfWidth: number }
  | { kind: 'ring'; inner: number; outer: number; gaps: number; gapShare: number }
  | { kind: 'cones'; aim?: 'hero' | 'random'; count: number; halfAngle: number; radius: number };

/** One of a BOSS's own attacks. A move with hpTrigger fires once when health first drops to that share. */
export interface BossMoveDef {
  id: string;
  /** Seconds the warning shows before it lands; never below MIN_WARNING. */
  warning: number;
  /** Seconds after it lands before the next move may begin. */
  cooldown: number;
  once?: boolean;
  hpTrigger?: number;
  shapes: ShapeDef[];
}

/** One floor's BOSS and its portal. */
export interface BossDef {
  /** Id of the layer it guards (see data/layers.json). */
  layer: string;
  id: string;
  name: string;
  /** The level the fight is balanced for; the hero's level scales its health. */
  level: number;
  hp: number;
  speed: number;
  radius: number;
  contactDamage: number;
  /** Flat damage taken off every hit. */
  armor: number;
  /** What one warned attack deals when it lands. */
  hazardDamage: number;
  /** How far from the hero it appears, in world units. */
  spawnDistance: number;
  /** The share of the usual crowd that stays during the fight. */
  enemyCapFactor: number;
  /** Share of the missing health that comes back when the hero moves on to the next floor. */
  healShare: number;
  /** The crowd during the fight never exceeds this many. */
  enemyCapMax: number;
  portal: { appearAt: number; distance: number; radius: number };
  /** Its own moves: scheduled ones repeat in order, hpTrigger ones fire once. */
  moves: BossMoveDef[];
}

/** How a cut card is drawn as a BOSS attack; every number is data. */
export interface CutMoveTuning {
  /** At most this many cut cards become BOSS moves. */
  maxCuts: number;
  /** How far from its centre scattered shapes may land. */
  scatter: number;
  lineHalfWidth: number;
  coneHalfAngle: number;
  /** Angle between neighbouring lines of a fan, in radians. */
  fanStep: number;
  /** Used when a card gives no radius or range. */
  defaultRadius: number;
  defaultRange: number;
  /** The longest a line may be. */
  lineMax: number;
  /** Each further card of the same behaviour is this much weaker, never below the floor. */
  decay: number;
  decayFloor: number;
}

function positive(row: Record<string, unknown>, key: string, id: string): number {
  const v = row[key];
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) throw new Error(`boss ${id}: ${key} must be > 0`);
  return v;
}

const SHAPE_KINDS = ['circles', 'line', 'fan', 'rays', 'refract', 'ring', 'cones'];

/** Checks a BOSS's move list: every move warns long enough and every shape is a known kind. */
function readMoves(raw: unknown, id: string): BossMoveDef[] {
  if (!Array.isArray(raw) || raw.length === 0) throw new Error(`boss ${id}: moves is missing`);
  const moves = raw.map(value => {
    const row = value as Record<string, unknown>, name = String(row.id);
    if (typeof row.warning !== 'number' || row.warning < MIN_WARNING) throw new Error(`boss ${id}: move ${name} must warn for at least ${MIN_WARNING} seconds`);
    if (typeof row.cooldown !== 'number' || row.cooldown <= 0) throw new Error(`boss ${id}: move ${name} needs a cooldown above 0`);
    if (!Array.isArray(row.shapes) || row.shapes.length === 0) throw new Error(`boss ${id}: move ${name} has no shapes`);
    for (const shape of row.shapes) if (!SHAPE_KINDS.includes(String((shape as { kind?: unknown }).kind))) throw new Error(`boss ${id}: move ${name} has an unknown shape`);
    return row as unknown as BossMoveDef;
  });
  if (moves.every(m => m.hpTrigger !== undefined)) throw new Error(`boss ${id}: needs at least one scheduled move`);
  return moves;
}

/** Checks data/bosses.json and returns its rows. */
export function readBosses(raw: unknown): BossDef[] {
  const list = (raw as { bosses?: unknown }).bosses;
  if (!Array.isArray(list)) throw new Error('bosses needs a "bosses" list');
  return list.map(value => {
    const row = value as Record<string, unknown>;
    const id = String(row.id);
    if (typeof row.layer !== 'string' || typeof row.name !== 'string') throw new Error(`boss ${id}: layer and name are needed`);
    const portal = row.portal as Record<string, unknown> | undefined;
    if (!portal) throw new Error(`boss ${id}: portal is missing`);
    const moves = readMoves(row.moves, id);
    return {
      layer: row.layer, id, name: row.name,
      level: positive(row, 'level', id), hp: positive(row, 'hp', id), speed: positive(row, 'speed', id), radius: positive(row, 'radius', id),
      contactDamage: positive(row, 'contactDamage', id), armor: positive(row, 'armor', id), hazardDamage: positive(row, 'hazardDamage', id),
      spawnDistance: positive(row, 'spawnDistance', id), enemyCapFactor: positive(row, 'enemyCapFactor', id), enemyCapMax: positive(row, 'enemyCapMax', id), healShare: positive(row, 'healShare', id),
      portal: { appearAt: positive(portal, 'appearAt', id), distance: positive(portal, 'distance', id), radius: positive(portal, 'radius', id) },
      moves,
    };
  });
}

/** Checks the cut-card tuning block of data/bosses.json. */
export function readCutMoves(raw: unknown): CutMoveTuning {
  const row = (raw as { cutMoves?: Record<string, unknown> }).cutMoves;
  if (!row) throw new Error('bosses needs a "cutMoves" block');
  const keys = ['maxCuts', 'scatter', 'lineHalfWidth', 'coneHalfAngle', 'fanStep', 'defaultRadius', 'defaultRange', 'lineMax', 'decay', 'decayFloor'] as const;
  for (const key of keys) positive(row, key, 'cutMoves');
  return row as unknown as CutMoveTuning;
}

export const BOSSES: readonly BossDef[] = readBosses(bosses);
export const CUT_MOVES: CutMoveTuning = readCutMoves(bosses);
