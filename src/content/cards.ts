// The card tables (plan KTD5), checked when the game starts. data/card_roster.json
// says which cards exist; data/cards_<school>.json says how each one plays.
import roster from '../../data/card_roster.json';
import shot from '../../data/cards_shot.json';
import blast from '../../data/cards_blast.json';
import orbit from '../../data/cards_orbit.json';
import summon from '../../data/cards_summon.json';
import functional from '../../data/cards_functional.json';

/** The four streams (投射、引爆、环绕近战、召唤触发) and the shared support pool. */
export const SCHOOLS = ['shot', 'blast', 'orbit', 'summon', 'functional'] as const;
/** Every attack card carries exactly this many affixes: what cutting it gives the player to paste. */
export const AFFIXES_PER_CARD = 2;
export const FAMILIES = ['projectile', 'melee', 'area', 'orbit', 'summon', 'control', 'defense', 'economy', 'utility'] as const;
export const TEMPLATES = ['projectile', 'melee', 'area', 'orbit', 'summon', 'passive', 'trigger', 'economy'] as const;
export const PROTOTYPES = ['projectile', 'aoe', 'dash', 'summon', 'zone', 'debuff', 'trigger'] as const;
export const MAX_LEVEL = 5;
/** The shortest warning any enemy attack may give, in seconds. */
export const MIN_WARNING = 0.6;

export type School = (typeof SCHOOLS)[number];
export type Family = (typeof FAMILIES)[number];
export type Template = (typeof TEMPLATES)[number];
export type Prototype = (typeof PROTOTYPES)[number];

/** The four semantic debuff fields; a debuff card carries exactly one (KTD7). */
export const DEBUFF_FIELDS = ['slowDebuff', 'vulnerableDebuff', 'attackSlowDebuff', 'pullDebuff'] as const;
export type DebuffField = (typeof DEBUFF_FIELDS)[number];

/** The five trigger conditions; a trigger card carries exactly one (KTD8). */
export const TRIGGER_FIELDS = ['counterOnDamage', 'punishStillFor', 'punishMoveFor', 'wagerKills', 'chestOffset'] as const;
export type TriggerField = (typeof TRIGGER_FIELDS)[number];

/**
 * The numbers every level row of a template must give. Others may be added.
 *
 * **area template semantics:** two flavors share one template — isPersistentArea (cards/area.ts) decides:
 *   - duration > 1 OR an arc row → persistent zone (持续区域); a fan (arc) pulses count times across duration,
 *     other zones tick every (tick) seconds while the zone lives
 *   - duration ≤ 1 and no arc → instant hit (瞬发), zone renders as a flash, duration is the flash lifetime, tick is ignored
 * **summon template:** duration > 1 → unit lives that long; summon unit behaviour lives in integration layer.
 */
const NEEDS: Record<Template, readonly string[]> = {
  projectile: ['damage', 'cooldown', 'count', 'speed', 'range', 'pierce', 'homing'],
  melee: ['damage', 'cooldown', 'radius'],
  area: ['damage', 'cooldown', 'radius', 'duration', 'tick'],
  orbit: ['damage', 'count', 'radius', 'hit_interval'],
  summon: ['damage', 'cooldown', 'count', 'duration'],
  passive: [],
  trigger: ['cooldown'],
  economy: [],
};

export type Row = Readonly<Record<string, number>>;

export interface Card {
  id: string;
  name: string;
  school: School;
  family: Family;
  /** Attack cards are weapons and summons; every other card is support. */
  slot: 'attack' | 'support';
  template: Template;
  /** What the player reads. */
  text: string;
  /** One full row for each level, first level first. */
  levels: readonly Row[];
  /** The affixes cutting this card offers; attack cards carry exactly two, support cards none. */
  affixes: readonly string[];
  /** What the BOSS and elites do with this card after it is cut. */
  boss: BossBlock;
}

export interface RosterEntry { id: string; name: string; school: School; family: Family; rework: boolean }

export const ROSTER = roster.cards as readonly RosterEntry[];

function numbers(value: unknown, where: string): Row {
  if (typeof value !== 'object' || value === null) throw new Error(`${where} is missing`);
  for (const [key, n] of Object.entries(value)) {
    if (typeof n !== 'number' || !Number.isFinite(n)) throw new Error(`${where}.${key} is not a number`);
  }
  return value as Row;
}

function oneOf<T extends string>(value: unknown, list: readonly T[], where: string): T {
  if (!list.includes(value as T)) throw new Error(`${where} must be one of ${list.join(', ')}`);
  return value as T;
}

/** How the BOSS and elites perform a cut: one of seven prototypes and its numbers. */
export interface BossBlock { prototype: Prototype; params: Row }

/** Checks a "boss" block; `who` names the card or affix in the error. */
export function readBossBlock(raw: unknown, who: string): BossBlock {
  const boss = raw as { prototype?: unknown; params?: unknown } | undefined;
  if (!boss) throw new Error(`${who}: boss version is missing`);
  const params = numbers(boss.params, `${who}: boss.params`);
  const prototype = oneOf(boss.prototype, PROTOTYPES, `${who}: boss.prototype`);
  if (!(params.warning! >= MIN_WARNING)) throw new Error(`${who}: boss.params.warning must be at least ${MIN_WARNING}`);
  if (!(params.cooldown! > 0)) throw new Error(`${who}: boss.params.cooldown must be above 0`);
  if (prototype === 'debuff') {
    const present = DEBUFF_FIELDS.filter(key => key in params);
    if (present.length !== 1) throw new Error(`${who}: boss.params needs exactly one of ${DEBUFF_FIELDS.join(', ')}`);
    if (!(params[present[0]!]! > 0)) throw new Error(`${who}: boss.params.${present[0]} must be above 0`);
    if (!(params.duration! > 0)) throw new Error(`${who}: debuff boss.params.duration must be above 0`);
  }
  if (prototype === 'trigger') {
    const present = TRIGGER_FIELDS.filter(key => key in params);
    if (present.length !== 1) throw new Error(`${who}: boss.params needs exactly one of ${TRIGGER_FIELDS.join(', ')}`);
  }
  if (prototype === 'summon' && !(params.hp! > 0)) throw new Error(`${who}: summon boss.params.hp must be above 0`);
  return { prototype, params };
}

/** Checks one card file against the roster; throws naming the card and the field. */
export function readCards(raw: unknown, known: readonly RosterEntry[] = ROSTER, withAffixes = true): Card[] {
  const list = (raw as { cards?: unknown }).cards;
  if (!Array.isArray(list)) throw new Error('a card file needs a "cards" list');
  return list.map((c: Record<string, unknown>) => {
    const id = String(c.id);
    const entry = known.find(k => k.id === id);
    if (!entry) throw new Error(`card ${id} is not in data/card_roster.json`);
    const template = oneOf(c.template, TEMPLATES, `card ${id}: template`);
    const slot = oneOf(c.slot, ['attack', 'support'] as const, `card ${id}: slot`);
    if (typeof c.text !== 'string' || !c.text) throw new Error(`card ${id}: text is missing`);
    if (!Array.isArray(c.levels) || c.levels.length < 1 || c.levels.length > MAX_LEVEL) {
      throw new Error(`card ${id}: levels needs 1 to ${MAX_LEVEL} rows`);
    }
    const levels = c.levels.map((row, i) => {
      const values = numbers(row, `card ${id}: levels[${i}]`);
      for (const key of NEEDS[template]) {
        if (!(key in values)) throw new Error(`card ${id}: levels[${i}].${key} is missing`);
      }
      return values;
    });
    const affixes = c.affixes === undefined && !withAffixes ? [] : c.affixes;
    if (!Array.isArray(affixes) || affixes.some(a => typeof a !== 'string')) throw new Error(`card ${id}: affixes must be a list of affix ids`);
    const want = withAffixes ? (slot === 'attack' ? AFFIXES_PER_CARD : 0) : affixes.length;
    if (affixes.length !== want || new Set(affixes).size !== affixes.length) {
      throw new Error(`card ${id}: a ${slot} card carries ${want} different affixes, not ${affixes.length}`);
    }
    const boss = readBossBlock(c.boss, `card ${id}`);
    return {
      id, name: entry.name, school: entry.school, family: entry.family, slot, template, text: c.text, levels,
      affixes: affixes as string[],
      boss,
    };
  });
}

/** Every card that can be played now. A new school file is added here. */
export function allCards(): Card[] {
  return [shot, blast, orbit, summon, functional].flatMap(file => readCards(file));
}
