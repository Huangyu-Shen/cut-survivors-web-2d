// The attack looks table (Area F plan U14/KTD13): every attack card names a
// geometry form, a palette paper, a trail and an instant-attack impact. The
// cards not listed here fall back to their school's row, and the render layer
// resolves bullet/shot/zone source slots through the run's card states — the
// game itself never carries a visual field.
import looks from '../../data/attack_looks.json';
import { allCards, type School } from './cards';
import { PALETTE } from './palette';

/** The geometry a flying attack is cut as. */
export const ATTACK_FORMS = [
  'sword', 'fireball', 'crescent', 'needle', 'orb', 'gear', 'beam', 'spark', 'hammer', 'coin', 'ring', 'star',
] as const;
export type AttackForm = (typeof ATTACK_FORMS)[number];

/** What an instant attack draws where it lands; `field` keeps a ground zone's own look. */
export const ATTACK_IMPACTS = ['pulse', 'slash', 'fan', 'ring', 'blast', 'strike', 'field'] as const;
export type AttackImpact = (typeof ATTACK_IMPACTS)[number];

/** The particle trail a flying attack leaves behind. */
export const ATTACK_TRAILS = ['none', 'blade', 'ember', 'spark', 'moon', 'mist'] as const;
export type AttackTrail = (typeof ATTACK_TRAILS)[number];

/** One resolved look: form and paper, plus how it flies and what it draws on landing. */
export interface AttackLook {
  form: AttackForm;
  color: string;
  trail: AttackTrail;
  impact: AttackImpact;
  /** Degrees-like radians per second the sprite turns by itself (boomerang, gear). */
  spin: number;
  /** Size multiplier over the baked form's base silhouette. */
  scale: number;
}

/** The shared particle pool's fixed budget and motion, so 2000 enemies never see it grow. */
export interface TrailTuning {
  capacity: number;
  life: number;
  size: number;
  drift: number;
  rise: number;
  shrink: number;
}

interface RawLook {
  form?: string;
  color?: string;
  trail?: string;
  impact?: string;
  spin?: number;
  scale?: number;
}

interface RawLooks {
  default: Required<RawLook>;
  schools: Record<string, RawLook>;
  trails: TrailTuning;
  marks: { cap: number };
  cards: Record<string, RawLook>;
}

/** Papers the enemy side owns after the M2 decoupling; a hero attack may not borrow them. */
const ENEMY_FAMILY = new Set(['ink', 'ink-violet', 'deep-indigo', 'plum', 'magenta', 'charcoal', 'slate']);

const RAW = looks as unknown as RawLooks;

function oneOf<T extends string>(value: unknown, list: readonly T[], where: string): T {
  if (!list.includes(value as T)) throw new Error(`${where} must be one of ${list.join(', ')}`);
  return value as T;
}

function palette(value: unknown, where: string): string {
  const raw = String(value);
  if (raw in PALETTE) {
    if (ENEMY_FAMILY.has(raw)) throw new Error(`${where} uses the enemy family paper ${raw}`);
    // The look carries the drawn hex; the name is only how the data file says it.
    return PALETTE[raw]!;
  }
  // A base row may already have been resolved to its hex, so accept those too.
  const named = Object.entries(PALETTE).find(([, hex]) => hex === raw);
  if (!named) throw new Error(`${where} is not a palette colour: ${raw}`);
  if (ENEMY_FAMILY.has(named[0])) throw new Error(`${where} uses the enemy family paper ${named[0]}`);
  return raw;
}

function number(value: unknown, where: string, min: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min) throw new Error(`${where} must be a number ≥ ${min}`);
  return value;
}

/** Merges an optional row over its base, validating every resolved field. */
function resolve(row: RawLook | undefined, base: RawLook, where: string): AttackLook {
  const value = row ?? {};
  return {
    form: oneOf(value.form ?? base.form, ATTACK_FORMS, `${where}.form`),
    color: palette(value.color ?? base.color, `${where}.color`),
    trail: oneOf(value.trail ?? base.trail, ATTACK_TRAILS, `${where}.trail`),
    impact: oneOf(value.impact ?? base.impact, ATTACK_IMPACTS, `${where}.impact`),
    spin: number(value.spin ?? base.spin, `${where}.spin`, 0),
    scale: number(value.scale ?? base.scale, `${where}.scale`, 0.1),
  };
}

function readTrails(raw: TrailTuning): TrailTuning {
  return {
    capacity: Math.floor(number(raw.capacity, 'trails.capacity', 1)),
    life: number(raw.life, 'trails.life', 0.01),
    size: number(raw.size, 'trails.size', 1),
    drift: number(raw.drift, 'trails.drift', 0),
    rise: number(raw.rise, 'trails.rise', 0),
    shrink: number(raw.shrink, 'trails.shrink', 0),
  };
}

/** The particle pool the flight trails draw from; capacity is a hard ceiling. */
export const TRAIL_TUNING: TrailTuning = readTrails(RAW.trails);
/** The most marks (per enemy) the mark layer draws before it stops adding slashes. */
export const ATTACK_MARK_CAP = Math.floor(number(RAW.marks?.cap, 'marks.cap', 1));

/** The school table every attack card resolves through. */
const SCHOOLS: Record<string, AttackLook> = (() => {
  const out: Record<string, AttackLook> = {};
  for (const [school, row] of Object.entries(RAW.schools)) out[school] = resolve(row, RAW.default, `schools.${school}`);
  return out;
})();

const CARDS = new Map(allCards().map(card => [card.id, card]));
const CACHE = new Map<string, AttackLook>();

/**
 * Rejects any row that names a card outside the book — a mistyped id would
 * otherwise sit in the table doing nothing. Exported so the negative path is
 * unit-tested with a deliberately bad table, not only at startup.
 */
export function checkLookCards(rows: { cards: Record<string, unknown> }, book: ReadonlyMap<string, unknown>): void {
  for (const id of Object.keys(rows.cards)) {
    if (!book.has(id)) throw new Error(`data/attack_looks.json lists unknown card ${id}`);
  }
}

/**
 * Validates the table against the card book. Throws naming the card and field
 * when an attack card has no entry, an entry belongs to no attack card, or a
 * resolved field is unrecognised — so a typo fails at startup, not in battle.
 */
function check(): void {
  if (!RAW.default) throw new Error('data/attack_looks.json needs a default row');
  checkLookCards(RAW, CARDS);
  for (const card of CARDS.values()) {
    const entry = RAW.cards[card.id];
    if (card.slot === 'attack' && !entry) throw new Error(`attack card ${card.id} has no entry in data/attack_looks.json`);
    if (entry && card.slot !== 'attack') throw new Error(`data/attack_looks.json lists ${card.id}, which is not an attack card`);
    if (entry) {
      const base = SCHOOLS[card.school];
      if (!base) throw new Error(`card ${card.id}: school ${card.school} has no attack look row`);
      resolve(entry, base, `cards.${card.id}`);
    }
  }
}
check();

/** The resolved flight/impact look of one card, cached because cards never change. */
export function attackLook(card: { id: string; school: School }): AttackLook {
  const cached = CACHE.get(card.id);
  if (cached) return cached;
  const base = SCHOOLS[card.school] ?? SCHOOLS.precision!;
  const look = resolve(RAW.cards[card.id], base, `cards.${card.id}`);
  CACHE.set(card.id, look);
  return look;
}

/** The part of a held card state the look resolver reads. */
export interface LookState {
  source: number;
  card: { id: string; school: School };
}

/**
 * Fills `out` with one look per source slot (Area F U14): the drawn colour of a
 * shot/zone comes from the card state that owns the slot, sealed cards included.
 * The caller keeps the map between frames so no per-frame allocation happens.
 */
export function readAttackLooks(states: readonly LookState[], out: Map<number, AttackLook> = new Map()): Map<number, AttackLook> {
  out.clear();
  for (const state of states) out.set(state.source, attackLook(state.card));
  return out;
}
