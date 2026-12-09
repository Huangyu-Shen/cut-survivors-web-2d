// The per-card probe (Area E plan U3/KTD4): put one card on a fixed baseline
// and compare one battle window with the same window without it. Attack cards
// are judged on their own effective damage; support cards are judged on the
// dimension their family is supposed to move. Conditional cards that cannot
// fire in a 45-second field window live in EXEMPTIONS, with a reason.
import { allCards, characterById, type Card, type EnemyDef, type School } from '../../src/content';
import {
  applyOffer, createRun, placeEnemy, refreshRunStats, stepRun, type EnemyInstance, type Run,
} from '../../src/game';
import { buildRunConfig } from '../../src/app/run-config';
import { sampleRun, steer, type RunSample } from './bot';

export const PROBE_SEED = 11;
/** Seconds each probe and its control play. */
export const PROBE_WINDOW = 45;
/** The levels a card is probed at, clamped to the rows the card actually has. */
export const PROBE_LEVELS: readonly number[] = [1, 2, 3, 4, 5];

/**
 * A training-ring dummy: effectively infinite HP, no speed, no damage. Attack
 * probes need a target that does not die in one hit, or every measurement is
 * capped by the spawn rate instead of by the card's throughput.
 */
const DUMMY: EnemyDef = {
  id: 'probe-dummy', name: 'probe-dummy', hp: 1e9, speed: 0, damage: 0, radius: 24, ai: 'chase', tint: 0,
};
/** A chaser that keeps the hero under pressure, so defence and kiting cards
 *  have a threat to answer. It cannot die, so the window stays comparable. */
const STRIKER: EnemyDef = {
  id: 'probe-striker', name: 'probe-striker', hp: 1e9, speed: 0, damage: 2, radius: 20, ai: 'chase', tint: 0,
};
/** Dummies around the hero this far out; one is enough to measure throughput.
 *  Kept inside the shortest melee reach (80) so an arc card is not measured at
 *  its exact boundary, where a single step of drift turns hits into misses. */
const RING_RADIUS = 80;
const RING_COUNT = 1;

const CARDS = allCards();

/**
 * Cards whose value is conditional on something a 45-second field window does
 * not reliably produce. Each entry must say why; the table has a hard cap (G7).
 */
export const EXEMPTIONS: Readonly<Record<string, string>> = {
  w_retaliate: 'trigger: only fires after the hero is hit',
  e_gamble: 'economy: pays per kill streak, judged by the purse instead',
  e_idle: 'economy: pays for standing still',
  p_chest: 'economy: BOSS chest only',
  p_luck: 'economy: changes drop luck, not the combat window',
  p_revive: 'conditional: needs a lethal hit',
  p_leftover: 'conditional: needs a kill to summon',
  p_growth: 'conditional: needs a level-up',
  p_magnet: 'conditional: needs gems already on the floor',
  p_shieldbreak: 'conditional: only pays off against shielded enemies',
  s_wall: 'conditional: needs enemies to walk into the wall',
  e_debtblade: 'conditional: scales with debt, not with the window',
  p_projspeed: 'projectile: speed changes time-to-target, not throughput at a stationary dummy',
  p_area: 'area: the bare starting weapon has no area card for the radius to grow',
  p_duration: 'area: the bare starting weapon has no timed effect to extend',
  p_comprehension: 'utility: triggers on card picks, outside the fixed combat window',
  p_evasion: 'defense: a continuous chaser re-hits after every dodge, so evasion only pays against discrete shots',
};

/** Which dimension a support card is expected to move. */
export type ProbeMetric = 'damage' | 'kills' | 'gold' | 'survival';

/** One card at one level, against its control. */
export interface ProbeRow {
  id: string;
  school: School;
  slot: 'attack' | 'support';
  family: string;
  template: string;
  level: number;
  /** The highest level the card has (probes clamp here). */
  maxLevel: number;
  metric: ProbeMetric;
  value: number;
  control: number;
  delta: number;
}

/** The audited version of one card, which G7 reads. */
export interface CardAuditRow {
  id: string;
  school: School;
  slot: 'attack' | 'support';
  template: string;
  /** Level 1..5 metric, padded with the last level when the card is shorter. */
  values: number[];
  /** For attacks, each level's value over its same-school, same-level median. */
  dominance: number[];
  exempted: string | null;
}

/** Picks the stance whose starting weapon is the probe baseline. */
function stanceFor(card: Card): string {
  return card.id === 'w_volley' ? 'sword-barrage' : 'sword-precision';
}

/** The window one card needs to express its value. */
export interface ProbeScenario {
  /** Drag a training dummy along so projectile throughput has a target. */
  withRing: boolean;
  /** A chaser's speed, or null for a calm window. */
  striker: number | null;
  /** Armour on the training dummy, so armour-pen cards have something to cut. */
  dummyArmor: number;
  /** Extra cards both runs carry so the probed support has something to modify. */
  baseline: readonly string[];
  /** The dimension the probe should read. */
  metric: ProbeMetric;
}

/** Defence stats only show up when something actually hits the hero. */
const DEFENSE_KEYS = [
  'armorBonus', 'maxShield', 'regenPerSec', 'lifestealPercent', 'invulnPeriod', 'dodgeBonus', 'maxHpBonus',
] as const;
/** Kiting stats need a chaser that a speed build can outrun and a slow can hold back. */
const MANEUVER_KEYS = ['speedBonus', 'slowAmount'] as const;

function hasAny(card: Card, keys: readonly string[]): boolean {
  return card.levels.some(level => keys.some(key => (level[key] ?? 0) > 0));
}

/** Picks the window a card is measured in, from the card's own data (KTD4). */
export function scenarioFor(card: Card): ProbeScenario {
  if (card.slot === 'attack') {
    return { withRing: true, striker: null, dummyArmor: 0, baseline: [], metric: 'damage' };
  }
  if (hasAny(card, DEFENSE_KEYS) || hasAny(card, MANEUVER_KEYS)) {
    // A 230 chaser is outrun by a speed build but not by the bare hero; a 400
    // chaser stays on top, so armour/shield/regen actually take hits.
    const kiting = hasAny(card, MANEUVER_KEYS);
    return { withRing: true, striker: kiting ? 230 : 400, dummyArmor: 0, baseline: [], metric: 'survival' };
  }
  if (hasAny(card, ['armorPenBonus'])) {
    return { withRing: true, striker: null, dummyArmor: 6, baseline: [], metric: 'damage' };
  }
  if (hasAny(card, ['resonanceBonus'])) {
    // Resonance pays on a duplicate of the firing school; the start is precision.
    return { withRing: true, striker: null, dummyArmor: 0, baseline: ['w_piercethrow'], metric: 'damage' };
  }
  if (hasAny(card, ['summonDamageBonus'])) {
    // A summon amplifier needs a summon to amplify and a target to hit.
    return { withRing: true, striker: null, dummyArmor: 0, baseline: ['s_bull'], metric: 'damage' };
  }
  // Economy cards are read from the purse, whatever family their roster row has.
  const metric = card.template === 'economy' ? 'gold' : metricFamily(card.family);
  return { withRing: metric === 'damage', striker: null, dummyArmor: 0, baseline: [], metric };
}

/** The metric a card is judged on, read from one window. */
export function metricOf(
  card: Card, sample: RunSample, scenario: ProbeScenario = scenarioFor(card),
): { metric: ProbeMetric; value: number } {
  if (card.slot === 'attack') return { metric: 'damage', value: sample.cardDamage };
  switch (scenario.metric) {
    case 'survival': return { metric: 'survival', value: sample.hpEnd };
    case 'gold': return { metric: 'gold', value: sample.gold };
    case 'kills': return { metric: 'kills', value: sample.kills };
    default: return { metric: 'damage', value: sample.totalDamage };
  }
}

/** Applies one card from the book at `level`. */
function equip(run: Run, card: Card, level: number): void {
  if (run.startingWeapon === card.id) {
    const state = run.cardStates.find(s => s.card.id === card.id);
    if (state) state.level = Math.min(level - 1, card.levels.length - 1);
    return;
  }
  applyOffer(run, { kind: 'card', card, isUpgrade: false }, CARDS);
  const state = run.cardStates.find(s => s.card.id === card.id);
  if (state) state.level = Math.min(level - 1, card.levels.length - 1);
}

/** Adds the training ring; `armor` makes armour-pen cards measurable. */
function addRing(run: Run, armor: number): void {
  for (let i = 0; i < RING_COUNT; i++) {
    const angle = (i / RING_COUNT) * Math.PI * 2;
    const dummy = armor > 0 ? { ...DUMMY, armor } : DUMMY;
    placeEnemy(run.enemies, dummy,
      run.player.x + Math.cos(angle) * RING_RADIUS, run.player.y + Math.sin(angle) * RING_RADIUS, 1);
  }
}

/** Adds the baseline package a support card needs to have something to modify. */
function addBaseline(run: Run, ids: readonly string[]): void {
  for (const id of ids) {
    const baseline = CARDS.find(entry => entry.id === id);
    if (baseline) equip(run, baseline, 1);
  }
}

/** Adds a chaser so defence and kiting cards face a real threat. */
function addStriker(run: Run, speed: number): void {
  placeEnemy(run.enemies, { ...STRIKER, speed }, run.player.x + 40, run.player.y, 1);
}

/** The run config a probe plays with. Striker scenarios go quiet: with no
 *  field spawns the striker is the only damage source, so dodge/armour numbers
 *  are not drowned out by an unrelated crowd. */
function probeConfig(quiet: boolean): ReturnType<typeof buildRunConfig> {
  const base = buildRunConfig(PROBE_SEED);
  if (!quiet) return base;
  const empty = [[0, 0]] as const;
  return {
    ...base,
    layers: base.layers.map(layer => ({ ...layer, curve: empty, spawnRate: empty, elites: [], hordeWaves: [] })),
  };
}

/** A run holding the stance's starting weapon, the probed card, and its scenario. */
export function probeRun(card: Card, level: number, scenario: ProbeScenario = scenarioFor(card)): Run {
  const character = characterById(stanceFor(card));
  const run = createRun({ character, ...probeConfig(scenario.striker !== null) });
  equip(run, card, level);
  addBaseline(run, scenario.baseline);
  if (scenario.striker !== null) addStriker(run, scenario.striker);
  if (scenario.withRing) addRing(run, scenario.dummyArmor);
  refreshRunStats(run);
  return run;
}

/** Keeps the training ring centred on the hero as it kites. */
function keepRing(run: Run): void {
  const ring = run.enemies.enemies.filter(e => e.kind === DUMMY.id);
  for (let i = 0; i < ring.length; i++) {
    const angle = (i / ring.length) * Math.PI * 2;
    ring[i]!.x = run.player.x + Math.cos(angle) * RING_RADIUS;
    ring[i]!.y = run.player.y + Math.sin(angle) * RING_RADIUS;
  }
}

/** Plays the fixed probe window, optionally dragging the training ring along. */
function probeWindow(run: Run, seconds: number, cardId: string, withRing: boolean): RunSample {
  const limit = run.t + seconds;
  let lastDir = { x: 0, y: 0 }, tick = 0;
  while (!run.result && run.t < limit) {
    if (tick++ % 6 === 0) {
      const v = steer(run), n = Math.hypot(v.x, v.y);
      lastDir = n > 1e-6 ? { x: v.x / n, y: v.y / n } : { x: 0, y: 0 };
    }
    stepRun(run, lastDir, 1 / 60);
    if (withRing) keepRing(run);
    run.events.clear();
  }
  return sampleRun(run, cardId);
}

/** A bare run on the same stance, carrying the same scenario extras. */
function controlRun(card: Card, scenario: ProbeScenario): Run {
  const character = characterById(stanceFor(card));
  const run = createRun({ character, ...probeConfig(scenario.striker !== null) });
  addBaseline(run, scenario.baseline);
  if (scenario.striker !== null) addStriker(run, scenario.striker);
  if (scenario.withRing) addRing(run, scenario.dummyArmor);
  refreshRunStats(run);
  return run;
}

/** Cached controls: one window per stance and scenario. */
const CONTROLS = new Map<string, RunSample>();

function controlSample(card: Card, scenario: ProbeScenario): RunSample {
  const key = [
    stanceFor(card), scenario.withRing, scenario.striker, scenario.dummyArmor, scenario.baseline.join('+'),
  ].join(':');
  const cached = CONTROLS.get(key);
  if (cached) return cached;
  const sample = probeWindow(controlRun(card, scenario), PROBE_WINDOW, '', scenario.withRing);
  CONTROLS.set(key, sample);
  return sample;
}

/** The dimension a support family is expected to move. */
function metricFamily(family: Card['family']): ProbeMetric {
  if (family === 'defense') return 'survival';
  if (family === 'economy') return 'gold';
  if (family === 'summon' || family === 'control') return 'kills';
  return 'damage';
}

/** Probes one card at one level. */
export function probeCard(card: Card, level: number): ProbeRow {
  const scenario = scenarioFor(card);
  const sample = probeWindow(probeRun(card, level, scenario), PROBE_WINDOW, card.id, scenario.withRing);
  const metric = metricOf(card, sample, scenario);
  const controlSampleValue = card.slot === 'attack'
    // For an attack the meaningful control is zero: the probe only measures
    // this card's own damage, not the starting weapon's.
    ? 0
    : metricOf(card, controlSample(card, scenario), scenario).value;
  const delta = metric.value - controlSampleValue;
  return {
    id: card.id, school: card.school, slot: card.slot, family: card.family, template: card.template,
    level, maxLevel: card.levels.length, metric: metric.metric, value: metric.value,
    control: controlSampleValue, delta,
  };
}

/** Median of a non-empty list. */
export function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const list = [...values].sort((a, b) => a - b);
  const mid = Math.floor(list.length / 2);
  return list.length % 2 === 1 ? list[mid]! : (list[mid - 1]! + list[mid]!) / 2;
}

/**
 * Turns probe rows into the audited rows G7 reads. Pads short cards with their
 * last level (levels past a card's rows do not exist in game either), and
 * computes dominance against the same-school, same-level attack median.
 */
export function auditProbes(rows: readonly ProbeRow[], cards: readonly Card[] = CARDS): CardAuditRow[] {
  const byCard = new Map<string, ProbeRow[]>();
  for (const row of rows) {
    const list = byCard.get(row.id) ?? [];
    list.push(row);
    byCard.set(row.id, list);
  }
  const medians = new Map<string, number>();
  for (const card of cards) {
    if (card.slot !== 'attack') continue;
    for (let level = 1; level <= card.levels.length; level++) {
      const key = `${card.school}:${level}`;
      if (medians.has(key)) continue;
      const peers = rows.filter(r => r.school === card.school && r.slot === 'attack' && r.level === level);
      if (peers.length > 0) medians.set(key, median(peers.map(r => r.value)));
    }
  }
  return cards.map(card => {
    const own = byCard.get(card.id) ?? [];
    const values: number[] = [];
    const dominance: number[] = [];
    for (let level = 1; level <= 5; level++) {
      const real = Math.min(level, card.levels.length);
      // Attacks are measured alone (delta === value); supports are measured as
      // the net gain over the same bare run, so the starting weapon cancels out.
      const value = own.find(r => r.level === real)?.delta ?? values[values.length - 1] ?? 0;
      values.push(value);
      if (card.slot === 'attack') {
        const med = medians.get(`${card.school}:${real}`) ?? 0;
        dominance.push(med > 0 ? value / med : 1);
      } else {
        dominance.push(1);
      }
    }
    return {
      id: card.id, school: card.school, slot: card.slot, template: card.template,
      values, dominance, exempted: EXEMPTIONS[card.id] ?? null,
    };
  });
}
