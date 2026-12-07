// Enemy table for a run. Game code receives validated rows; it never opens JSON.
import enemies from '../../data/enemies.json';

export type EnemyAI = 'chase' | 'ranged' | 'charge' | 'ward' | 'bomb';

/** One enemy template, validated and ready for spawner. */
export interface EnemyDef {
  id: string;
  name: string;
  hp: number;
  speed: number;
  damage: number;
  radius: number;
  ai: EnemyAI;
  tint: number;
  armor?: number;
  attackRange?: number;
  windup?: number;
  splitInto?: string;
  splitCount?: number;
  chargeSpeed?: number;
  chargeWidth?: number;
  chargeWindup?: number;
  auraRadius?: number;
  auraReduction?: number;
  blastRadius?: number;
  /** Ranged: how fast, how far and how wide its shot is, and seconds between shots. */
  shotSpeed?: number;
  shotRange?: number;
  shotRadius?: number;
  fireGap?: number;
  /** Charge: distance at which it aims, how far it rushes, and seconds it is stunned after. */
  chargeTrigger?: number;
  chargeDistance?: number;
  chargeRecover?: number;
  /** Bomb: distance at which the fuse starts, and the fuse in seconds. */
  fuseRange?: number;
  fuse?: number;
  /** If set, this enemy only spawns at or after this many seconds into the layer. */
  layer1OnlyAfter?: number;
  /** The first floor (1, 2 or 3) on which it appears; absent means from the start. */
  fromLayer?: number;
  /** XP a kill gives, as a multiple of the floor's XP face value. */
  xpFactor?: number;
  /** True when every kill drops gold. */
  goldAlways?: boolean;
  /** True for enemies that only appear as split products or other special sources. */
  notSpawned?: boolean;
  /** Natural spawn abundance weight. */
  weight?: number;
  /** Per-floor armor overrides [L1, L2, L3]. */
  armorByLayer?: readonly number[];
  /** Minimum elapsed seconds on `fromLayer` before this enemy may spawn. */
  minLayerTime?: number;
  /** Maximum live count of this enemy kind on field. */
  maxOnScreen?: number;
  /** Seconds after death before split children spawn. */
  splitDelay?: number;
  /** Elite specialization and per-layer stats when this row defines an elite. */
  eliteKind?: 'hunter' | 'warden';
  hpByLayer?: readonly number[];
  damageByLayer?: readonly number[];
  refLevelByLayer?: readonly number[];
  wardDuration?: number;
  wardCooldown?: number;
  wardRadius?: number;
  wardReduction?: number;
  wardMoveFactor?: number;
  huntCooldown?: number;
  cutCastInterval?: number;
  cutFirstDelay?: number;
  cutGuaranteeWindow?: number;
  cutCastMargin?: number;
  eliteDrops?: readonly ('heal' | 'magnet' | 'bomb')[];
}

function num(row: Record<string, unknown>, key: string, id: string): number {
  const v = row[key];
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) throw new Error(`${id}: ${key} must be > 0`);
  return v;
}

const VALID_AI: readonly EnemyAI[] = ['chase', 'ranged', 'charge', 'ward', 'bomb'];

/** Reads data/enemies.json, validates every template. */
export function readEnemies(raw: unknown): EnemyDef[] {
  const list = (raw as { enemies?: unknown }).enemies;
  if (!Array.isArray(list) || list.length === 0) throw new Error('enemies needs a non-empty "enemies" list');
  const defs: EnemyDef[] = [];
  for (const value of list) {
    const row = value as Record<string, unknown>;
    const id = String(row.id);
    if (typeof row.name !== 'string') throw new Error(`${id}: name missing`);
    const ai = row.ai;
    if (!VALID_AI.includes(ai as EnemyAI)) throw new Error(`${id}: ai must be one of ${VALID_AI.join(', ')}`);
    if (typeof row.tint !== 'number' || !Number.isFinite(row.tint)) throw new Error(`${id}: tint must be a number`);
    const def: EnemyDef = {
      id, name: row.name, ai: ai as EnemyAI, tint: row.tint,
      hp: num(row, 'hp', id), speed: num(row, 'speed', id),
      damage: num(row, 'damage', id), radius: num(row, 'radius', id),
    };
    if (typeof row.armor === 'number' && row.armor >= 0) def.armor = row.armor;
    if (typeof row.attackRange === 'number') def.attackRange = num(row, 'attackRange', id);
    if (typeof row.windup === 'number') def.windup = num(row, 'windup', id);
    if (typeof row.splitInto === 'string') def.splitInto = row.splitInto;
    if (typeof row.splitCount === 'number') def.splitCount = num(row, 'splitCount', id);
    if (typeof row.chargeSpeed === 'number') def.chargeSpeed = num(row, 'chargeSpeed', id);
    if (typeof row.chargeWidth === 'number') def.chargeWidth = num(row, 'chargeWidth', id);
    if (typeof row.chargeWindup === 'number') def.chargeWindup = num(row, 'chargeWindup', id);
    if (typeof row.auraRadius === 'number') def.auraRadius = num(row, 'auraRadius', id);
    if (typeof row.auraReduction === 'number' && row.auraReduction >= 0 && row.auraReduction <= 1) def.auraReduction = row.auraReduction;
    if (typeof row.blastRadius === 'number') def.blastRadius = num(row, 'blastRadius', id);
    for (const key of ['shotSpeed', 'shotRange', 'shotRadius', 'fireGap', 'chargeTrigger', 'chargeDistance', 'chargeRecover', 'fuseRange', 'fuse'] as const) {
      if (typeof row[key] === 'number') def[key] = num(row, key, id);
    }
    if (typeof row.layer1OnlyAfter === 'number') def.layer1OnlyAfter = row.layer1OnlyAfter;
    if (typeof row.fromLayer === 'number') def.fromLayer = row.fromLayer;
    if (typeof row.xpFactor === 'number') def.xpFactor = num(row, 'xpFactor', id);
    if (row.goldAlways === true) def.goldAlways = true;
    if (row.notSpawned === true) def.notSpawned = true;
    if (typeof row.weight === 'number') def.weight = num(row, 'weight', id);
    if (Array.isArray(row.armorByLayer)) def.armorByLayer = row.armorByLayer.map(v => Number(v));
    if (typeof row.minLayerTime === 'number') def.minLayerTime = row.minLayerTime;
    if (typeof row.maxOnScreen === 'number') def.maxOnScreen = num(row, 'maxOnScreen', id);
    if (typeof row.splitDelay === 'number') def.splitDelay = num(row, 'splitDelay', id);
    if (row.eliteKind === 'hunter' || row.eliteKind === 'warden') def.eliteKind = row.eliteKind;
    for (const arrKey of ['hpByLayer', 'damageByLayer', 'refLevelByLayer'] as const) {
      if (Array.isArray(row[arrKey])) def[arrKey] = (row[arrKey] as unknown[]).map(v => Number(v));
    }
    for (const k of ['wardDuration', 'wardCooldown', 'wardRadius', 'wardMoveFactor', 'huntCooldown', 'cutCastInterval', 'cutFirstDelay', 'cutGuaranteeWindow', 'cutCastMargin'] as const) {
      if (typeof row[k] === 'number') def[k] = num(row, k, id);
    }
    if (typeof row.wardReduction === 'number' && row.wardReduction >= 0 && row.wardReduction <= 1) def.wardReduction = row.wardReduction;
    if (Array.isArray(row.eliteDrops)) {
      def.eliteDrops = (row.eliteDrops as unknown[]).filter((v): v is 'heal' | 'magnet' | 'bomb' => v === 'heal' || v === 'magnet' || v === 'bomb');
    }
    defs.push(def);
  }
  // Validate splitInto references existing defs.
  for (const d of defs) {
    if (d.splitInto && !defs.find(x => x.id === d.splitInto)) throw new Error(`${d.id}: splitInto ${d.splitInto} does not exist`);
  }
  return defs;
}

/** All enemy templates from data/enemies.json, validated at import. */
export const ENEMIES: readonly EnemyDef[] = readEnemies(enemies);

/** Find by id, or throw. */
export function enemyById(id: string): EnemyDef {
  const found = ENEMIES.find(e => e.id === id);
  if (!found) throw new Error(`unknown enemy ${id}`);
  return found;
}
