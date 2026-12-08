// Plan U2: the HUD readout is only allowed if its numbers match real settlement.
// Every damage/interval claim below is checked by running the full stepRun and
// reading the enemy's real HP loss / the real time between hits; the 87×5 guard
// makes a new data field fail until it is displayed or classified.
import { describe, expect, it } from 'vitest';
import {
  AI_TUNING, BOSSES, BOSS_SCALING, BOSS_SUMMON_TUNING, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING,
  DEBUFF_TUNING, ENEMIES, ESSENCE_TUNING, FIELD_TUNING, LAYERS, LOOT, MAX_LEVEL_CAP, MERCHANT, MERCHANT_PRICES,
  OFFER_TUNING, PICKUP_TUNING, SUMMON_TUNING, TRIGGER_TUNING, UI_TEXT, XP_CURVE, XP_EXTRAPOLATION, ZONE_TUNING, allCards,
  type Row, type Template,
} from '../../../src/content';
import {
  cardReadout, createRun, currentBonuses, READOUT_FIELD_COVERAGE, READOUT_INTERNAL_FIELDS, refreshRunStats, stepRun,
  type CardReadout, type Run,
} from '../../../src/game';
import type { CardState } from '../../../src/game/cards/behaviour';
import { isPersistentArea } from '../../../src/game/cards/area';
import { applyDebuff } from '../../../src/game/combat/debuffs';
import { cardBonuses, PASSIVE_ROW_BONUS } from '../../../src/game/cards/bonuses';
import type { EnemyInstance } from '../../../src/game/enemies/runtime';

const CARDS = allCards();
const CARD = (id: string) => CARDS.find(card => card.id === id)!;
const chaser = ENEMIES.find(enemy => enemy.id === 'chaser')!;
const ZERO = { x: 0, y: 0 };
const STEP = 1 / 60;
const NEVER_HURT = 1e6;

function arena(held: readonly string[]): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 7, xpCurve: XP_CURVE, cards: CARDS, enemies: ENEMIES,
    bossDefs: BOSSES, bullets: BULLETS,
    loot: LOOT, combat: COMBAT_TUNING, fieldTuning: FIELD_TUNING, offerTuning: OFFER_TUNING, cutTuning: CUT_TUNING,
    merchantPrices: MERCHANT_PRICES, ai: AI_TUNING, bossScaling: BOSS_SCALING, summonTuning: SUMMON_TUNING,
    pickupTuning: PICKUP_TUNING, essenceTuning: ESSENCE_TUNING, zoneTuning: ZONE_TUNING, debuffTuning: DEBUFF_TUNING,
    triggerTuning: TRIGGER_TUNING, bossSummonTuning: BOSS_SUMMON_TUNING, xpExtrapolation: XP_EXTRAPOLATION,
    maxLevelCap: MAX_LEVEL_CAP, cutMoves: CUT_MOVES, merchantPlan: MERCHANT,
  });
  run.cardStates.length = 0;
  for (const id of held) run.cardStates.push({ card: CARD(id), level: 0, source: run.cardStates.length, wait: 0 });
  refreshRunStats(run);
  run.player.hp = run.player.maxHp = 1e9;
  return run;
}

function placeEnemy(run: Run, x: number, y: number, overrides: Partial<EnemyInstance> = {}): EnemyInstance {
  const enemy: EnemyInstance = {
    kind: chaser.id, ai: chaser.ai, x, y, hp: NEVER_HURT, radius: 12, speed: 0, damage: 0, armor: 0,
    flash: 0, windup: 0, chargeTimer: 0, ...overrides,
  };
  run.enemies.enemies.push(enemy);
  return enemy;
}

function value(readout: CardReadout, key: string): number {
  const found = readout.metrics.find(item => item.key === key);
  expect(found, `${readout.cardId} emits ${key}`).toBeDefined();
  return found!.value;
}

/** Runs until the enemy's HP drops `drops` times, returning each drop's time and size. */
function hits(run: Run, enemy: EnemyInstance, drops = 2, limit = 900): { t: number; loss: number }[] {
  const out: { t: number; loss: number }[] = [];
  let hp = enemy.hp;
  for (let i = 0; i < limit && out.length < drops; i++) {
    stepRun(run, ZERO, STEP);
    if (enemy.hp < hp) { out.push({ t: run.t, loss: hp - enemy.hp }); hp = enemy.hp; }
  }
  return out;
}

/**
 * Metric keys one row field must surface, or an empty list when that field is
 * deliberately not shown for this row (an instant burst's duration placeholder,
 * a non-fan count). Deleting any push in `cardReadout` removes one of these keys
 * and turns the 87×5 guard red.
 */
function shownMetrics(template: Template, row: Row, key: string): string[] {
  switch (template) {
    case 'projectile':
      return key === 'cooldown' ? ['interval'] : [key];
    case 'area':
      if (key === 'cooldown') return ['interval'];
      if (key === 'duration') return isPersistentArea(row) ? ['duration'] : [];
      if (key === 'tick') {
        if (!isPersistentArea(row)) return [];
        return row.arc === undefined || (row.count ?? 0) > 0 ? ['tick'] : [];
      }
      if (key === 'arc') return row.arc !== undefined ? ['arc'] : [];
      if (key === 'count') return row.arc !== undefined ? ['count'] : [];
      return [key];
    case 'melee':
      return key === 'cooldown' ? ['interval'] : [key];
    case 'orbit':
      return [key];
    case 'summon':
      if (key === 'cooldown') return ['redeploy'];
      if (key === 'speed') return ['moveSpeed'];
      if (key === 'inheritPercent') return ['inheritHp', 'inheritArmor', 'inheritSpeed'];
      return [key];
    case 'passive':
      return [key, `${key}#total`];
    case 'trigger':
      return key === 'cooldown' ? ['interval'] : [key];
    case 'economy':
      return [key];
  }
}

describe('card readout matches real settlement (U2)', () => {
  it('projectile: damage and fire interval match the enemy HP loss under real stepRun', () => {
    const run = arena(['w_homing', 'p_might', 'p_haste']);
    const enemy = placeEnemy(run, 100, 0);
    const readout = cardReadout(run, run.cardStates[0]!);
    const damage = value(readout, 'damage'), interval = value(readout, 'interval');
    expect(damage).toBeGreaterThan(CARD('w_homing').levels[0]!.damage!);
    expect(interval).toBeLessThan(CARD('w_homing').levels[0]!.cooldown!);

    const landed = hits(run, enemy, 2);
    expect(landed).toHaveLength(2);
    expect(landed[0]!.loss).toBe(Math.round(damage));
    expect(Math.abs(landed[1]!.t - landed[0]!.t - interval)).toBeLessThanOrEqual(2 * STEP + 1e-9);
  });

  it('area: the strike lands its readout damage and repeats on the readout interval', () => {
    const run = arena(['w_strike', 'p_might', 'p_haste']);
    const enemy = placeEnemy(run, 200, 0);
    const readout = cardReadout(run, run.cardStates[0]!);
    const landed = hits(run, enemy, 2);
    expect(landed[0]!.loss).toBe(Math.round(value(readout, 'damage')));
    expect(Math.abs(landed[1]!.t - landed[0]!.t - value(readout, 'interval'))).toBeLessThanOrEqual(2 * STEP + 1e-9);
  });

  it('instant area: duration/tick placeholders are never shown and never deal extra damage', () => {
    const run = arena(['w_strike']);
    const enemy = placeEnemy(run, 200, 0);
    const readout = cardReadout(run, run.cardStates[0]!);
    expect(readout.metrics.some(metric => metric.key === 'duration'), 'an instant burst has no duration').toBe(false);
    expect(readout.metrics.some(metric => metric.key === 'tick'), 'an instant burst has no tick').toBe(false);
    const interval = value(readout, 'interval');
    const landed = hits(run, enemy, 2);
    expect(landed).toHaveLength(2);
    expect(Math.abs(landed[1]!.t - landed[0]!.t - interval), 'the dummy only takes the next burst after the interval').toBeLessThanOrEqual(2 * STEP + 1e-9);
  });

  it('fan: the shown tick is duration / count and matches the real zone pulse spacing', () => {
    const run = arena(['w_fan']);
    const row = CARD('w_fan').levels[0]!;
    const enemy = placeEnemy(run, 60, 0);
    const readout = cardReadout(run, run.cardStates[0]!);
    const tick = value(readout, 'tick');
    expect(tick).toBeCloseTo(row.duration! / row.count!, 9);
    expect(value(readout, 'duration')).toBeCloseTo(row.duration!, 9);
    const landed = hits(run, enemy, 3);
    expect(landed).toHaveLength(3);
    for (let i = 1; i < landed.length; i++) {
      expect(Math.abs((landed[i]!.t - landed[i - 1]!.t) - tick), 'zone pulses follow the shown tick').toBeLessThanOrEqual(2 * STEP + 1e-9);
    }
  });

  it('summon: a speed-only unit reads as movement speed and deploys at that ground speed', () => {
    const run = arena(['s_imp']);
    const row = CARD('s_imp').levels[0]!;
    const readout = cardReadout(run, run.cardStates[0]!);
    expect(value(readout, 'moveSpeed')).toBe(row.speed!);
    expect(readout.metrics.some(metric => metric.key === 'speed'), 'a walking unit is not a projectile').toBe(false);
    placeEnemy(run, 400, 0);
    for (let i = 0; i < 60 && run.summons.length === 0; i++) stepRun(run, ZERO, STEP);
    expect(run.summons.length).toBeGreaterThan(0);
    expect(run.summons[0]!.speed).toBe(row.speed!);
  });

  it('piercethrow + focus: the shown pen stacks with the passive and matches real HP loss on armour', () => {
    const run = arena(['w_piercethrow', 'p_focus']);
    const enemy = placeEnemy(run, 100, 0, { armor: 20 });
    const readout = cardReadout(run, run.cardStates[0]!);
    const pen = value(readout, 'armorPen');
    expect(pen).toBeCloseTo(CARD('w_piercethrow').levels[0]!.armorPen! + CARD('p_focus').levels[0]!.armorPenBonus!, 9);
    expect(pen).toBeGreaterThan(CARD('w_piercethrow').levels[0]!.armorPen!);
    expect(pen).toBeLessThanOrEqual(COMBAT_TUNING.armorPenCap);
    const raw = value(readout, 'damage');
    const landed = hits(run, enemy, 1);
    expect(landed).toHaveLength(1);
    expect(landed[0]!.loss).toBe(Math.max(1, Math.round(raw - enemy.armor * (1 - pen))));
  });

  it('melee: the sweep lands its readout damage and repeats on the readout interval', () => {
    const run = arena(['w_sweep', 'p_might', 'p_haste']);
    const enemy = placeEnemy(run, 100, 0);
    const readout = cardReadout(run, run.cardStates[0]!);
    const landed = hits(run, enemy, 2);
    expect(landed[0]!.loss).toBe(Math.round(value(readout, 'damage')));
    expect(Math.abs(landed[1]!.t - landed[0]!.t - value(readout, 'interval'))).toBeLessThanOrEqual(2 * STEP + 1e-9);
  });

  it('orbit: a blade hit deals the readout damage and volleys stay on its interval', () => {
    const run = arena(['w_tornado']);
    const enemy = placeEnemy(run, 110, 0);
    const readout = cardReadout(run, run.cardStates[0]!);
    const interval = value(readout, 'hit_interval');
    const landed = hits(run, enemy, 2);
    expect(landed[0]!.loss).toBe(Math.round(value(readout, 'damage')));
    const ratio = (landed[1]!.t - landed[0]!.t) / interval;
    expect(Math.abs(ratio - Math.round(ratio)) * interval).toBeLessThanOrEqual(4 * STEP + 1e-9);
  });

  it('summon: the deployed unit deals the readout damage and the slot shows real cooldown seconds', () => {
    const run = arena(['w_drone', 'p_might']);
    const enemy = placeEnemy(run, 100, 0);
    const state = run.cardStates[0]!;
    const damage = value(cardReadout(run, state), 'damage');
    const landed = hits(run, enemy, 1, 600);
    expect(landed[0]!.loss).toBe(Math.round(damage));

    expect(run.summons.length).toBeGreaterThan(0);
    const cooldown = cardReadout(run, state).cooldown!;
    const factor = (1 - currentBonuses(run).cooldown) / 1;
    expect(cooldown.left).toBeCloseTo((state.redeployLeft ?? 0) * factor, 9);
    expect(cooldown.ratio).toBeCloseTo((state.redeployLeft ?? 0) / (state.redeployTotal ?? 1), 9);
    expect(cooldown.left).toBeGreaterThan(0);
    expect(cooldown.ratio).toBeGreaterThan(0);
    expect(cooldown.ratio).toBeLessThanOrEqual(1);
  });

  it('summon essence raises the displayed unit damage and the real hit by the same amount', () => {
    const run = arena(['w_drone']);
    run.essence.summon = 10;
    const enemy = placeEnemy(run, 100, 0);
    const readout = cardReadout(run, run.cardStates[0]!);
    expect(value(readout, 'damage')).toBeCloseTo(CARD('w_drone').levels[0]!.damage! * (1 + 10 * ESSENCE_TUNING.summonDamage), 9);
    const landed = hits(run, enemy, 1, 600);
    expect(landed[0]!.loss).toBe(Math.round(value(readout, 'damage')));
  });

  it('an attack-slow debuff stretches the readout interval and the real shot spacing', () => {
    const run = arena(['w_homing', 'p_haste']);
    const enemy = placeEnemy(run, 100, 0);
    applyDebuff(run, 'attackSlow', 0.2, 30);
    const readout = cardReadout(run, run.cardStates[0]!);
    const interval = value(readout, 'interval');
    expect(interval).toBeCloseTo(CARD('w_homing').levels[0]!.cooldown! * (1 - 0.08) / 0.8, 9);
    const landed = hits(run, enemy, 2);
    expect(Math.abs(landed[1]!.t - landed[0]!.t - interval)).toBeLessThanOrEqual(3 * STEP + 1e-9);
  });

  it('economy: gold is multiplied by the gold bonus while its interval ignores cooldown reduction', () => {
    const run = arena(['p_chest', 'p_haste']);
    const readout = cardReadout(run, run.cardStates[0]!);
    expect(value(readout, 'goldInterval')).toBe(CARD('p_chest').levels[0]!.goldInterval!);
    expect(value(readout, 'goldAmount')).toBe(CARD('p_chest').levels[0]!.goldAmount! * (1 + currentBonuses(run).goldBonus));

    for (let i = 0; i < 3599; i++) stepRun(run, ZERO, STEP);
    expect(run.gold).toBe(0);
    for (let i = 0; i < 6; i++) stepRun(run, ZERO, STEP);
    expect(run.gold).toBe(Math.round(value(readout, 'goldAmount')));
  });

  it('every one of the 87 cards at each level actually surfaces every non-internal row field', () => {
    expect(CARDS).toHaveLength(87);
    const run = arena([]);
    for (const card of CARDS) {
      const known = new Set([...READOUT_FIELD_COVERAGE[card.template], ...READOUT_INTERNAL_FIELDS[card.template]]);
      const internal = new Set(READOUT_INTERNAL_FIELDS[card.template]);
      for (let level = 0; level < card.levels.length; level++) {
        const row = card.levels[level]!;
        const state: CardState = { card, level, source: 0, wait: 0 };
        run.cardStates = [state];
        const readout = cardReadout(run, state);
        const keys = new Set(readout.metrics.map(metric => metric.key));
        if (card.template === 'area' && !isPersistentArea(row)) {
          expect(keys.has('duration'), `${card.id} Lv${level + 1} is instant: no duration`).toBe(false);
          expect(keys.has('tick'), `${card.id} Lv${level + 1} is instant: no tick`).toBe(false);
        }
        if (card.template === 'summon') {
          expect(keys.has('speed'), `${card.id} Lv${level + 1} speed is 移速, not 弹速`).toBe(false);
        }
        for (const key of Object.keys(row)) {
          expect(known.has(key), `${card.id} Lv${level + 1} row field "${key}" must be shown or classified internal`).toBe(true);
          if (internal.has(key)) continue;
          for (const expected of shownMetrics(card.template, row, key)) {
            expect(keys.has(expected), `${card.id} Lv${level + 1} field "${key}" must emit ${expected}`).toBe(true);
          }
        }
        expect(readout.metrics.length, `${card.id} Lv${level + 1}`).toBeGreaterThan(0);
        for (const metric of readout.metrics) {
          const base = metric.key.includes('#') ? metric.key.slice(0, metric.key.indexOf('#')) : metric.key;
          expect(UI_TEXT.metrics[base], `${card.id} label ${metric.key}`).toBeTruthy();
          expect(UI_TEXT.units[metric.unit], `${card.id} unit ${metric.unit}`).toBeDefined();
          expect(Number.isFinite(metric.value), `${card.id} ${metric.key}`).toBe(true);
        }
      }
    }
    // The two bonus-driven projectile lines have no row field to derive from; check
    // them on a loadout where the crit bonus is live so deleting either push reddens.
    const critRun = arena(['p_crit']);
    for (const card of CARDS.filter(c => c.template === 'projectile')) {
      const keys = new Set(cardReadout(critRun, { card, level: 0, source: 0, wait: 0 }).metrics.map(metric => metric.key));
      expect(keys.has('critChance'), `${card.id} shows the live crit chance`).toBe(true);
      expect(keys.has('critFactor'), `${card.id} shows the live crit factor`).toBe(true);
    }
  });

  it('passive rows agree with cardBonuses through the shared row→bonus table', () => {
    for (const card of CARDS.filter(c => c.template === 'passive')) {
      for (let level = 0; level < card.levels.length; level++) {
        const row = card.levels[level]!;
        const state: CardState = { card, level, source: 0, wait: 0 };
        const bonus = cardBonuses([state], BULLETS.cooldownCap);
        for (const key of Object.keys(row)) {
          const field = PASSIVE_ROW_BONUS[key];
          expect(field, `${card.id} ${key}`).toBeDefined();
          if (key === 'maxStacks' || key === 'slowRadius' || key === 'slowAmount') {
            expect(bonus[field!]).toBe(row[key]!);
          } else {
            expect(bonus[field!]).toBeCloseTo(row[key]!, 9);
          }
        }
        const readout = cardReadout(arena([card.id]), { ...state });
        for (const key of Object.keys(row)) {
          expect(readout.metrics.some(metric => metric.key === key), `${card.id} ${key} shown`).toBe(true);
          expect(readout.metrics.some(metric => metric.key === `${key}#total`), `${card.id} ${key} total`).toBe(true);
        }
      }
    }
  });

  it('does not touch RNG, states or bonuses', () => {
    const run = arena(['w_homing', 'p_might', 'p_haste']);
    const before = JSON.stringify([run.cardStates, run.bonuses, run.essence]);
    let calls = 0;
    (run as { rng: () => number }).rng = () => { calls += 1; return 0.5; };
    const first = cardReadout(run, run.cardStates[0]!);
    const second = cardReadout(run, run.cardStates[0]!);
    expect(second).toEqual(first);
    expect(calls).toBe(0);
    expect(JSON.stringify([run.cardStates, run.bonuses, run.essence])).toBe(before);
  });
});
