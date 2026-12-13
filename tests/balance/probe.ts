// The per-card probe (Area E plan U3/KTD4): put one card on a fixed baseline
// and compare one battle window with the same window without it. Attack cards
// are judged on their own effective damage; support cards are judged on the
// dimension their family is supposed to move. Conditional cards that cannot
// fire in a 45-second field window live in EXEMPTIONS, with a reason.
import { allCards, characterById, type Affix, type Card, type EnemyDef, type School } from '../../src/content';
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
  id: 'probe-striker', name: 'probe-striker', hp: 1e9, speed: 0, damage: 20, radius: 20, ai: 'chase', tint: 0,
};
/** Dummies around the hero this far out; one is enough to measure throughput.
 *  Kept inside the shortest melee reach (80) so an arc card is not measured at
 *  its exact boundary, where a single step of drift turns hits into misses. */
const RING_RADIUS = 80;
const RING_COUNT = 1;

/** The extra windows an attack is also measured in (v0.1.5 R20): a packed ring, and a
 *  retreat with the chasers behind. */
export type AttackScene = 'single' | 'crowd' | 'kite';
export const ATTACK_SCENES: readonly AttackScene[] = ['single', 'crowd', 'kite'];
/** Crowd dummies sit on two circles so area and pierce have bodies to reach. */
const CROWD_RINGS: readonly (readonly [number, number])[] = [[6, 80], [10, 160]];
/** Chaser offsets behind a hero that keeps walking toward +x. */
const KITE_OFFSETS: readonly (readonly [number, number])[] = [[-70, 0], [-120, 30], [-120, -30], [-180, 0]];
/** A survival window refills to this share of max HP after every step, so healing and
 *  damage both add up without hitting either end of the bar. */
const SURVIVAL_ANCHOR = 0.5;

const CARDS = allCards();

/**
 * Cards whose value is conditional on something a 45-second field window does
 * not reliably produce. Each entry must say why; the table has a hard cap (G7).
 */
/** Cards whose single-target ceiling is the all-attack median, never their school's (R24). */
/** w_strike: its blast school-mates are crowd and utility cards, so a single-target spike is judged against every attack. */
const ALL_ATTACK_CEILING: ReadonlySet<string> = new Set(['w_fist', 'w_strike']);

export const EXEMPTIONS: Readonly<Record<string, string>> = {
  e_gamble: 'economy: pays per kill streak, which the fixed window does not measure',
  e_idle: 'economy: pays for standing still',
  p_chest: 'economy: BOSS chest only',
  p_luck: 'economy: changes drop luck, not the combat window',
  p_revive: 'conditional: needs a lethal hit',
  p_leftover: 'conditional: needs a kill to summon',
  p_growth: 'conditional: needs a level-up',
  p_magnet: 'conditional: needs gems already on the floor',
  p_shieldbreak: 'conditional: only pays off against shielded enemies',
  s_wall: 'conditional: needs enemies to walk into the wall',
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
  /** Attack cards only: the same figure in the crowd and retreat windows. */
  crowd?: number;
  kite?: number;
}

/** The audited version of one card, which G7 reads. */
export interface CardAuditRow {
  id: string;
  school: School;
  slot: 'attack' | 'support';
  template: string;
  /** Level 1..5 metric, padded with the last level when the card is shorter. */
  values: number[];
  /** For attacks, each level's single-target value over its same-school, same-level median. */
  dominance: number[];
  /** For attacks, each level's best-window value over the all-attack median. */
  strength: number[];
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
    return { withRing: true, striker: kiting ? (hasAny(card, ['slowAmount']) ? 250 : 230) : 400, dummyArmor: 0, baseline: [], metric: 'survival' };
  }
  if (hasAny(card, ['armorPenBonus'])) {
    return { withRing: true, striker: null, dummyArmor: 6, baseline: [], metric: 'damage' };
  }
  if (hasAny(card, ['resonanceBonus'])) {
    // Resonance pays on a duplicate of the firing school; the start is the shot stream.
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
    // The health pool counts too, so max-HP cards read beside healing and mitigation.
    case 'survival': return { metric: 'survival', value: (sample.hpNet ?? 0) + (sample.maxHp ?? 0) };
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

/** Keeps the training dummies where the window wants them around the hero. */
function keepRing(run: Run, scene: AttackScene): void {
  const ring = run.enemies.enemies.filter(e => e.kind === DUMMY.id);
  const spots: (readonly [number, number])[] = scene === 'kite' ? [...KITE_OFFSETS]
    : scene === 'crowd'
      ? CROWD_RINGS.flatMap(([count, radius]) => Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2;
        return [Math.cos(angle) * radius, Math.sin(angle) * radius] as const;
      }))
      : ring.map((_, i) => {
        const angle = (i / ring.length) * Math.PI * 2;
        return [Math.cos(angle) * RING_RADIUS, Math.sin(angle) * RING_RADIUS] as const;
      });
  for (let i = 0; i < ring.length; i++) {
    ring[i]!.x = run.player.x + spots[i % spots.length]![0];
    ring[i]!.y = run.player.y + spots[i % spots.length]![1];
  }
}

/** Plays the fixed probe window, optionally dragging the training ring along. */
function probeWindow(
  run: Run, seconds: number, cardId: string, withRing: boolean,
  scene: AttackScene = 'single', survival = false,
): RunSample {
  const limit = run.t + seconds;
  let lastDir = { x: 0, y: 0 }, tick = 0, hpNet = 0;
  while (!run.result && run.t < limit) {
    if (tick++ % 6 === 0) {
      const v = steer(run), n = Math.hypot(v.x, v.y);
      lastDir = n > 1e-6 ? { x: v.x / n, y: v.y / n } : { x: 0, y: 0 };
    }
    if (withRing) keepRing(run, scene);
    const before = run.player.maxHp * SURVIVAL_ANCHOR;
    if (survival) run.player.hp = before;
    stepRun(run, scene === 'kite' ? { x: 1, y: 0 } : lastDir, 1 / 60);
    if (survival) hpNet += run.player.hp - before;
    if (withRing) keepRing(run, scene);
    run.events.clear();
  }
  return { ...sampleRun(run, cardId), hpNet, maxHp: run.player.maxHp };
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
  const sample = probeWindow(controlRun(card, scenario), PROBE_WINDOW, '', scenario.withRing, 'single', scenario.metric === 'survival');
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

/** One attack card's own damage in the crowd or retreat window. */
function sceneDamage(card: Card, level: number, scene: AttackScene): number {
  const scenario = scenarioFor(card);
  const run = probeRun(card, level, { ...scenario, withRing: false });
  const bodies = scene === 'crowd' ? CROWD_RINGS.reduce((sum, [count]) => sum + count, 0) : KITE_OFFSETS.length;
  for (let i = 0; i < bodies; i++) placeEnemy(run.enemies, DUMMY, run.player.x + RING_RADIUS, run.player.y, 1);
  return probeWindow(run, PROBE_WINDOW, card.id, true, scene).cardDamage;
}

/** Probes one card at one level. */
export function probeCard(card: Card, level: number): ProbeRow {
  const scenario = scenarioFor(card);
  const sample = probeWindow(probeRun(card, level, scenario), PROBE_WINDOW, card.id, scenario.withRing, 'single', scenario.metric === 'survival');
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
    ...(card.slot === 'attack' ? { crowd: sceneDamage(card, level, 'crowd'), kite: sceneDamage(card, level, 'kite') } : {}),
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
  const sceneValue = (row: ProbeRow, scene: AttackScene): number =>
    scene === 'single' ? row.value : (scene === 'crowd' ? row.crowd : row.kite) ?? 0;
  // Medians count damaging cards only, so a wall or a shield never drags the bar to zero.
  const medianOf = (level: number, scene: AttackScene, school?: School): number => median(rows
    .filter(r => r.slot === 'attack' && r.level === level && (school === undefined || r.school === school))
    .map(r => sceneValue(r, scene))
    .filter(v => v > 0));
  return cards.map(card => {
    const own = byCard.get(card.id) ?? [];
    const values: number[] = [];
    const dominance: number[] = [];
    const strength: number[] = [];
    for (let level = 1; level <= 5; level++) {
      const real = Math.min(level, card.levels.length);
      // Attacks are measured alone (delta === value); supports are measured as
      // the net gain over the same bare run, so the starting weapon cancels out.
      const row = own.find(r => r.level === real);
      values.push(row?.delta ?? values[values.length - 1] ?? 0);
      if (card.slot !== 'attack' || !row) {
        dominance.push(1);
        strength.push(1);
        continue;
      }
      const peers = rows.filter(r => r.slot === 'attack' && r.school === card.school && r.level === real && r.value > 0);
      let best = 0, top = 0;
      for (const scene of ATTACK_SCENES) {
        const all = medianOf(real, scene);
        if (all > 0) best = Math.max(best, sceneValue(row, scene) / all);
        // The ceiling stays a single-target rule: area cards are meant to multiply in a crowd.
        // A school with one damaging card is compared with every attack instead (KTD10).
        const school = peers.length > 1 && !ALL_ATTACK_CEILING.has(card.id) ? medianOf(real, scene, card.school) : all;
        if (scene === 'single' && school > 0) top = sceneValue(row, scene) / school;
      }
      strength.push(best);
      dominance.push(top);
    }
    return {
      id: card.id, school: card.school, slot: card.slot, template: card.template,
      values, dominance, strength, exempted: EXEMPTIONS[card.id] ?? null,
    };
  });
}

/** One attack card's own damage in a window, with `affixes` pasted on it (the combo probe). */
export function comboDamage(card: Card, level: number, affixes: readonly Affix[], scene: AttackScene): number {
  const scenario = scenarioFor(card);
  const run = probeRun(card, level, { ...scenario, withRing: scene === 'single' });
  const state = run.cardStates.find(s => s.card.id === card.id);
  if (state && affixes.length > 0) state.affixes = [...affixes];
  if (scene === 'crowd') {
    const bodies = CROWD_RINGS.reduce((sum, [count]) => sum + count, 0);
    for (let i = 0; i < bodies; i++) placeEnemy(run.enemies, DUMMY, run.player.x + RING_RADIUS, run.player.y, 1);
  }
  return probeWindow(run, PROBE_WINDOW, card.id, true, scene).cardDamage;
}
