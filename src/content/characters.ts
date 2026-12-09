// Character and layer tables for a run. Game code receives validated rows;
// it never opens these JSON files itself.
import characters from '../../data/characters.json';
import layers from '../../data/layers.json';
import type { ShapeName } from '../core';
import type { School } from './cards';

/** Stance traits that modify the starting weapon's behaviour (plan U6/KTD6). */
export const TRAITS = ['zhuifeng', 'lianshe'] as const;
export type Trait = (typeof TRAITS)[number];

/** 追锋 tuning: which target kinds outrank distance, and by how much (plan U5/KTD6). */
export interface ZhuiFengTuning {
  /** Score bonus for a threat target; negative means "always first". */
  threatBonus: number;
  /** Enemy kinds treated as threats. */
  threatKinds: readonly string[];
}

/** 连射 tuning: shots between volleys and the extra projectiles the volley gets. */
export interface LianSheTuning {
  streak: number;
  extraShots: number;
}

/** The tuning of a stance trait; read from data/characters.json. */
export interface TraitTuning {
  zhuifeng?: ZhuiFengTuning;
  lianshe?: LianSheTuning;
}

/** The pre-U5 posture literals, retained only as references for the migration
 *  tests; the reader no longer falls back to them (plan U5/KTD6). */
export const LEGACY_ZHUI_FENG: ZhuiFengTuning = { threatBonus: -500, threatKinds: ['elite', 'boss', 'ranged'] };
export const LEGACY_LIAN_SHE: LianSheTuning = { streak: 3, extraShots: 1 };

/** One playable stance and its starting values. */
export interface Character {
  id: string;
  character: 'sword';
  name: string;
  shortName: string;
  school: Extract<School, 'precision' | 'barrage'>;
  /** Which stance trait wraps the starting weapon; must be one of TRAITS. */
  trait: Trait;
  /** Values the trait behaviour reads; filled from data/characters.json. */
  traitTuning?: TraitTuning;
  startingWeapon: string;
  maxHp: number;
  speed: number;
  armor: number;
  shape: ShapeName;
  lines: readonly string[];
  tag: string;
}

export interface EliteScheduleSlot {
  kind: 'hunter' | 'warden';
  at: number;
}

export interface HordeWaveSlot {
  at: number;
  count: number;
}

/** One floor's shared multipliers and presentation data. */
export interface Layer {
  id: string;
  index: number;
  name: string;
  hpMultiplier: number;
  damageMultiplier: number;
  bossCastGap: number;
  /** Key points [seconds, enemies per second]: the most that may appear per second while the field is below its target. */
  spawnRate: readonly (readonly [number, number])[];
  paper: string;
  /** Key points for enemy target count: [seconds, targetCount]. Linear between points. */
  curve: readonly (readonly [number, number])[];
  rage: {
    targetIncrement: number;
    targetInterval: number;
    targetCap: number;
    hpPerMinute: number;
    damagePerMinute: number;
    miniEliteInterval?: number;
  };
  maxEnemyShots?: number;
  elites?: readonly EliteScheduleSlot[];
  hordeWaves?: readonly HordeWaveSlot[];
}

/** Checks a finite positive number and returns it with its narrow type. */
function number(row: Record<string, unknown>, key: string, id: string, positive = true): number {
  const value = row[key];
  if (typeof value !== 'number' || !Number.isFinite(value) || (positive ? value <= 0 : value < 0)) {
    throw new Error(`${id}: ${key} must be ${positive ? 'above 0' : '0 or above'}`);
  }
  return value;
}

/** Checks a finite signed number and returns it. */
function signed(row: Record<string, unknown>, key: string, id: string): number {
  const value = row[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${id}: ${key} must be a number`);
  return value;
}

/** Reads the trait tuning for `trait`. Missing or malformed tuning throws: a
 *  silent fallback to the old code literals would let data rot go unnoticed. */
function readTraitTuning(row: Record<string, unknown>, trait: Trait, id: string): TraitTuning {
  const raw = row.traitTuning;
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`${id}: traitTuning is required`);
  }
  const table = raw as Record<string, unknown>;
  if (trait === 'zhuifeng') {
    const own = table.zhuifeng;
    if (own === null || typeof own !== 'object' || Array.isArray(own)) {
      throw new Error(`${id}: traitTuning.zhuifeng is required for the zhuifeng trait`);
    }
    const rowTuning = own as Record<string, unknown>;
    const kinds = rowTuning.threatKinds;
    if (!Array.isArray(kinds) || kinds.length === 0 || kinds.some(kind => typeof kind !== 'string')) {
      throw new Error(`${id}: zhuifeng.threatKinds must be a non-empty string list`);
    }
    return {
      zhuifeng: {
        threatBonus: signed(rowTuning, 'threatBonus', id),
        threatKinds: kinds as string[],
      },
    };
  }
  const own = table.lianshe;
  if (own === null || typeof own !== 'object' || Array.isArray(own)) {
    throw new Error(`${id}: traitTuning.lianshe is required for the lianshe trait`);
  }
  const rowTuning = own as Record<string, unknown>;
  return {
    lianshe: {
      streak: number(rowTuning, 'streak', id),
      extraShots: number(rowTuning, 'extraShots', id, false),
    },
  };
}

/** Reads and validates data/characters.json, naming the bad stance. */
export function readCharacters(raw: unknown): Character[] {
  const list = (raw as { characters?: unknown }).characters;
  if (!Array.isArray(list) || list.length === 0) throw new Error('characters needs a non-empty "characters" list');
  return list.map(value => {
    const row = value as Record<string, unknown>, id = String(row.id);
    if (row.character !== 'sword') throw new Error(`${id}: this build only supports the sword character`);
    if (row.school !== 'precision' && row.school !== 'barrage') throw new Error(`${id}: unsupported school ${String(row.school)}`);
    if (!TRAITS.includes(row.trait as Trait)) throw new Error(`${id}: trait must be one of ${TRAITS.join(', ')}`);
    if (typeof row.startingWeapon !== 'string' || !row.startingWeapon) throw new Error(`${id}: startingWeapon is missing`);
    if (typeof row.name !== 'string' || typeof row.shortName !== 'string' || typeof row.tag !== 'string') {
      throw new Error(`${id}: name, shortName and tag are required`);
    }
    if (!['star', 'arrow'].includes(String(row.shape))) throw new Error(`${id}: unsupported card shape`);
    if (!Array.isArray(row.lines) || row.lines.some(line => typeof line !== 'string')) throw new Error(`${id}: lines must be strings`);
    const trait = row.trait as Trait;
    return {
      id, character: 'sword', name: row.name, shortName: row.shortName, school: row.school,
      trait,
      traitTuning: readTraitTuning(row, trait, id),
      startingWeapon: row.startingWeapon, shape: row.shape as ShapeName, lines: row.lines as string[], tag: row.tag,
      maxHp: number(row, 'maxHp', id), speed: number(row, 'speed', id), armor: number(row, 'armor', id, false),
    };
  });
}

/** Reads and validates data/layers.json in floor order. */
export function readLayers(raw: unknown): Layer[] {
  const list = (raw as { layers?: unknown }).layers;
  if (!Array.isArray(list) || list.length !== 3) throw new Error('layers needs exactly three floors');
  return list.map((value, i) => {
    const row = value as Record<string, unknown>, id = String(row.id);
    if (row.index !== i + 1) throw new Error(`${id}: layer index must be ${i + 1}`);
    if (typeof row.name !== 'string' || !row.name) throw new Error(`${id}: name is missing`);
    if (typeof row.paper !== 'string' || !/^#[0-9a-f]{6}$/i.test(row.paper)) throw new Error(`${id}: paper must be a six-digit colour`);
    const points = (name: string): readonly (readonly [number, number])[] => {
      const raw = row[name];
      if (!Array.isArray(raw) || raw.length < 2) throw new Error(`${id}: ${name} needs at least 2 key points`);
      return raw.map((p, k) => {
        if (!Array.isArray(p) || p.length !== 2) throw new Error(`${id}: ${name} point ${k} must be [seconds, value]`);
        if (typeof p[0] !== 'number' || typeof p[1] !== 'number') throw new Error(`${id}: ${name} point ${k} values must be numbers`);
        return [p[0], p[1]] as const;
      });
    };
    const curve = points('curve'), spawnRate = points('spawnRate');
    const rageRaw = row.rage as Record<string, unknown> | undefined;
    if (!rageRaw) throw new Error(`${id}: rage is missing`);
    const rage = {
      targetIncrement: number(rageRaw, 'targetIncrement', id),
      targetInterval: number(rageRaw, 'targetInterval', id),
      targetCap: number(rageRaw, 'targetCap', id),
      hpPerMinute: number(rageRaw, 'hpPerMinute', id),
      damagePerMinute: number(rageRaw, 'damagePerMinute', id),
      ...(typeof rageRaw.miniEliteInterval === 'number' ? { miniEliteInterval: number(rageRaw, 'miniEliteInterval', id) } : {}),
    };
    const elites = Array.isArray(row.elites)
      ? row.elites.map(s => ({ kind: (s as { kind: 'hunter' | 'warden' }).kind, at: Number((s as { at: number }).at) }))
      : undefined;
    const hordeWaves = Array.isArray(row.hordeWaves)
      ? row.hordeWaves.map(w => ({ at: Number((w as { at: number }).at), count: Number((w as { count: number }).count) }))
      : undefined;
    const maxEnemyShots = typeof row.maxEnemyShots === 'number' ? number(row, 'maxEnemyShots', id) : undefined;
    return {
      id, index: i + 1, name: row.name, paper: row.paper,
      hpMultiplier: number(row, 'hpMultiplier', id), damageMultiplier: number(row, 'damageMultiplier', id),
      bossCastGap: number(row, 'bossCastGap', id),
      curve, spawnRate, rage,
      ...(maxEnemyShots !== undefined ? { maxEnemyShots } : {}),
      ...(elites ? { elites } : {}),
      ...(hordeWaves ? { hordeWaves } : {}),
    };
  });
}

/** The two stances available in the first friend build. */
export const CHARACTERS: readonly Character[] = readCharacters(characters);
/** All three floors, indexed in game order. */
export const LAYERS: readonly Layer[] = readLayers(layers);

/** Finds a stance by id, failing loudly if the app asked for unknown content. */
export function characterById(id: string): Character {
  const found = CHARACTERS.find(c => c.id === id);
  if (!found) throw new Error(`unknown character ${id}`);
  return found;
}
