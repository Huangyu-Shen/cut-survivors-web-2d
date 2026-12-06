// The BOSS table: one row per floor that has a BOSS. Game code receives validated rows.
import bosses from '../../data/bosses.json';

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
  /** What one warned attack deals when it lands. */
  hazardDamage: number;
  /** How far from the hero it appears, in world units. */
  spawnDistance: number;
  /** The share of the usual crowd that stays during the fight. */
  enemyCapFactor: number;
  /** The crowd during the fight never exceeds this many. */
  enemyCapMax: number;
  portal: { appearAt: number; distance: number; radius: number };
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
    return {
      layer: row.layer, id, name: row.name,
      level: positive(row, 'level', id), hp: positive(row, 'hp', id), speed: positive(row, 'speed', id), radius: positive(row, 'radius', id),
      contactDamage: positive(row, 'contactDamage', id), hazardDamage: positive(row, 'hazardDamage', id),
      spawnDistance: positive(row, 'spawnDistance', id), enemyCapFactor: positive(row, 'enemyCapFactor', id), enemyCapMax: positive(row, 'enemyCapMax', id),
      portal: { appearAt: positive(portal, 'appearAt', id), distance: positive(portal, 'distance', id), radius: positive(portal, 'radius', id) },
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
