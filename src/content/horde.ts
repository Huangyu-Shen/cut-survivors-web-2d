// data/combat_horde.json, checked and typed. Speeds are logical pixels a
// second, distances logical pixels, times seconds, shares and chances 0 to 1.
import file from '../../data/combat_horde.json';

/** The table's groups and entries, as the file spells them. */
const ENTRIES = {
  field: ['width', 'height'],
  hero: ['speed', 'radius', 'pickup_radius'],
  enemy: ['radius', 'spacing', 'speed_min', 'speed_max', 'health', 'spawn_clearance', 'flash_seconds', 'tri_share', 'dart_share', 'diamond_share'],
  elite: ['radius', 'speed', 'health', 'xp'],
  area: ['interval', 'radius', 'reach', 'damage'],
  shot: ['speed', 'radius', 'damage', 'life', 'rest'],
  foe_shot: ['speed', 'radius', 'life'],
  warning: ['radius', 'seconds', 'reach'],
  xp: ['value'],
  crit: ['chance', 'factor'],
} as const;

/** How the horde fights: sizes, speeds, damage and chances. */
export interface HordeTuning {
  field: { width: number; height: number };
  hero: { speed: number; radius: number; pickupRadius: number };
  /** Normal enemies. spacing is how close two centres may stay; the shares pick a shape, the rest are hexagons. */
  enemy: { radius: number; spacing: number; speedMin: number; speedMax: number; health: number; spawnClearance: number; flashSeconds: number; triShare: number; dartShare: number; diamondShare: number };
  elite: { radius: number; speed: number; health: number; xp: number };
  /** Blasts around the hero, one every interval, centred up to reach away. */
  area: { interval: number; radius: number; reach: number; damage: number };
  /** The hero's bullets pass through; after a hit one rests before it can hit again. */
  shot: { speed: number; radius: number; damage: number; life: number; rest: number };
  foeShot: { speed: number; radius: number; life: number };
  warning: { radius: number; seconds: number; reach: number };
  xp: { value: number };
  crit: { chance: number; factor: number };
}

const camel = (name: string): string => name.replace(/_(\w)/g, (_, c: string) => c.toUpperCase());

/**
 * The horde's values, from data/combat_horde.json or the table given. Throws
 * naming the entry that is missing or not a number.
 *
 * @example
 * const tuning = readHordeTuning();
 */
export function readHordeTuning(raw: unknown = file): HordeTuning {
  const table = raw as Record<string, Record<string, unknown> | undefined>;
  const read: Record<string, Record<string, number>> = {};
  for (const [group, entries] of Object.entries(ENTRIES)) {
    const values: Record<string, number> = {};
    for (const entry of entries) {
      const value = table[group]?.[entry];
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new Error(`data/combat_horde.json: ${group}.${entry} is missing or not a number`);
      }
      values[camel(entry)] = value;
    }
    read[camel(group)] = values;
  }
  return read as unknown as HordeTuning;
}
