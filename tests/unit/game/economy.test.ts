// Economy cards turn kills, standing still, moving, or time into gold (plan U16/KTD9).
// The rule is chosen by the row's own fields, never by the card id; fractional gold and
// kill remainders carry in CardState, and the run applies goldBonus once when it grants.
import { describe, expect, it } from 'vitest';
import { BULLETS, CHARACTERS, COMBAT_TUNING, ENEMIES, LAYERS, LOOT, PICKUP_TUNING, XP_CURVE,  type Card } from '../../../src/content';
import { createRun, refreshRunStats, stepRun, type Run } from '../../../src/game';
import { buildCardStates, type CardState, type CardWorld } from '../../../src/game/cards';
import { economy } from '../../../src/game/cards/economy';
import { legacyCards } from '../../fixtures/legacy-cards';

const CARDS = legacyCards();
const WORLD_HERO = { x: 0, y: 0, faceX: 1, faceY: 0 };

function card(id: string): Card {
  const found = CARDS.find(c => c.id === id);
  if (!found) throw new Error(`missing card ${id}`);
  return found;
}

/** One economy card driven by hand, with the world values each scenario needs. */
function probe(id: string, level = 0, values: { speed?: () => number; kills?: () => number; rng?: () => number } = {}) {
  const target = card(id);
  const gold: number[] = [];
  const state: CardState = { card: target, level, source: 0, wait: 0 };
  const world: CardWorld = {
    hero: WORLD_HERO,
    nearest: () => null,
    shoot: () => {}, zone: () => {}, summon: () => {}, summonRoom: () => 0,
    hasTakenDamage: () => false,
    grantGold: n => { gold.push(n); },
    lastKills: values.kills ?? (() => 0),
    heroSpeed: values.speed ?? (() => 0),
    rng: values.rng ?? (() => 0.5),
  };
  const behaviour = economy();
  return {
    gold, state,
    advance(seconds: number, dt = 0.1): void {
      const steps = Math.round(seconds / dt);
      for (let i = 0; i < steps; i++) behaviour(state, target.levels[level]!, world, dt);
    },
    step(dt = 0.1): void { behaviour(state, target.levels[level]!, world, dt); },
  };
}

const total = (gold: readonly number[]): number => gold.reduce((sum, n) => sum + n, 0);

function bare(held: string[]): Run {
  const run = createRun({ character: CHARACTERS[0]!, layers: LAYERS, seed: 1, xpCurve: XP_CURVE, cards: CARDS });
  run.cardStates = buildCardStates(held, CARDS);
  return run;
}

const ZERO = { x: 0, y: 0 };
const STEP = 1 / 60;

/** A full run fixture with real enemy/combat tuning, for the end-to-end kill and bonus paths. */
function battle(held: string[]): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 1, xpCurve: XP_CURVE, cards: CARDS,
    enemies: ENEMIES, bullets: BULLETS, loot: LOOT, combat: COMBAT_TUNING, pickupTuning: PICKUP_TUNING,
  });
  run.cardStates = buildCardStates(held, CARDS);
  refreshRunStats(run);
  return run;
}

/** Places `count` fragile enemies in a ring inside an area card's radius. */
function ring(run: Run, count: number, hp: number, radius: number): void {
  const def = ENEMIES[0]!;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    run.enemies.enemies.push({
      kind: def.id, ai: def.ai,
      x: Math.cos(angle) * radius, y: Math.sin(angle) * radius,
      hp, radius: 12, speed: 0, damage: 0, armor: 0, flash: 0, windup: 0, chargeTimer: 0,
    });
  }
}

describe('e_gamble pays per kill interval', () => {
  it('level 1 pays nothing for 259 kills and one [20, 50] roll on the 260th', () => {
    let kills = 0;
    const p = probe('e_gamble', 0, { kills: () => kills });
    for (let i = 0; i < 259; i++) { kills = 1; p.step(); kills = 0; }
    expect(p.gold).toEqual([]);
    kills = 1;
    p.step();
    expect(p.gold).toEqual([35]); // fixed rng 0.5: floor(0.5 × 31) + 20
    expect(p.state.killCarry).toBe(0);
  });

  it('pays twice and carries the remainder for 525 kills in one step', () => {
    const p = probe('e_gamble', 0, { kills: () => 525, rng: () => 0.5 });
    p.step();
    expect(p.gold).toEqual([35, 35]);
    expect(p.state.killCarry).toBe(5);
  });

  it('rolls inside [minGold, maxGold]', () => {
    const low = probe('e_gamble', 4, { kills: () => 180, rng: () => 0 });
    low.step();
    expect(low.gold).toEqual([40]);
    const high = probe('e_gamble', 4, { kills: () => 180, rng: () => 0.999999 });
    high.step();
    expect(high.gold).toEqual([90]);
  });
});

describe('e_idle pays while the hero stands still', () => {
  it('level 3 pays 45 gold over 30 still seconds and nothing at speed 30', () => {
    const still = probe('e_idle', 2, { speed: () => 0 });
    still.advance(30);
    expect(total(still.gold)).toBe(45);
    const moving = probe('e_idle', 2, { speed: () => 30 });
    moving.advance(30);
    expect(moving.gold).toEqual([]);
  });

  it('keeps the fraction of a partial second for the next step', () => {
    // Level 5 pays 2.5/s: 0.2 s makes 0.5 gold, still short of one whole coin.
    const p = probe('e_idle', 4, { speed: () => 0 });
    p.advance(0.2);
    expect(p.gold).toEqual([]);
    expect(p.state.goldCarry).toBeCloseTo(0.5);
    p.advance(0.2);
    expect(total(p.gold)).toBe(1);
    expect(p.state.goldCarry).toBeCloseTo(0);
  });
});

describe('e_roam pays while the hero moves', () => {
  const speedCheck = (speed: number): number => {
    const p = probe('e_roam', 0, { speed: () => speed });
    p.advance(20);
    return total(p.gold);
  };

  it('level 1 pays 16 gold over 20s at 100, nothing at 79, and pays at the exact 80 threshold', () => {
    expect(speedCheck(100)).toBe(16);
    expect(speedCheck(79)).toBe(0);
    expect(speedCheck(80)).toBe(16);
  });
});

describe('p_chest pays on a fixed interval', () => {
  it('level 1 pays nothing at 59.9 s and 40 gold at 60 s', () => {
    const p = probe('p_chest', 0);
    p.advance(59.9);
    expect(p.gold).toEqual([]);
    p.step();
    expect(p.gold).toEqual([40]);
    expect(p.state.clock).toBeLessThan(1);
  });

  it('level 5 pays 140 gold every 40 s', () => {
    const p = probe('p_chest', 4);
    p.advance(39.9);
    expect(p.gold).toEqual([]);
    p.step();
    expect(p.gold).toEqual([140]);
  });
});

describe('the run grants economy gold through its own adapter', () => {
  it('applies the gold bonus once when the chest pays (p_greed level 5)', () => {
    const run = bare(['p_chest', 'p_greed']);
    run.cardStates[1]!.level = 4;
    for (let i = 0; i < 3605; i++) stepRun(run, ZERO, STEP);
    expect(run.gold).toBe(68);
  });

  it('does not let p_haste speed up income pacing', () => {
    const run = bare(['p_chest', 'p_haste']);
    run.cardStates[1]!.level = 4;
    for (let i = 0; i < 60 * 50; i++) stepRun(run, ZERO, STEP);
    expect(run.gold).toBe(0);
    expect((run.cardStates[0]!.clock ?? 0)).toBeLessThan(60);
  });

  it('freezes every economy accumulator while the run is paused', () => {
    const run = bare(['p_chest', 'e_idle']);
    run.clock.paused = true;
    for (let i = 0; i < 60 * 65; i++) stepRun(run, ZERO, STEP);
    expect(run.gold).toBe(0);
    expect(run.cardStates[0]!.clock ?? 0).toBe(0);
    expect(run.cardStates[1]!.goldCarry ?? 0).toBe(0);
  });
});

describe('small gold bonuses survive many 1-gold payouts (KTD9)', () => {
  it('e_idle level 5 with p_greed level 1 keeps the +15% bonus instead of rounding it away', () => {
    const run = bare(['e_idle', 'p_greed']);
    run.cardStates[0]!.level = 4;
    for (let i = 0; i < 60 * 100; i++) stepRun(run, ZERO, STEP);
    expect(run.gold).toBeGreaterThanOrEqual(285);
    expect(run.gold).toBeLessThanOrEqual(288);
  });

  it('e_roam level 5 while moving with p_greed level 5 keeps the +70% bonus instead of doubling', () => {
    const run = bare(['e_roam', 'p_greed']);
    run.cardStates[0]!.level = 4;
    run.cardStates[1]!.level = 4;
    const move = { x: 1, y: 0 };
    for (let i = 0; i < 60 * 100; i++) stepRun(run, move, STEP);
    expect(run.gold).toBeGreaterThanOrEqual(338);
    expect(run.gold).toBeLessThanOrEqual(340);
  });
});

describe('e_gamble closes the real kill loop', () => {
  it('turns 260 stepRun kills into one payout on the next step', () => {
    const run = battle(['e_gamble', 'w_quake']);
    (run as unknown as { rng: () => number }).rng = () => 0.5;
    ring(run, 260, 1, 120);
    stepRun(run, ZERO, STEP); // w_quake bursts in Phase 4; cleanupDead records in Phase 5
    expect(run.killEvents).toHaveLength(260);
    expect(run.gold).toBe(0);
    stepRun(run, ZERO, STEP); // economy Phase 3 reads the previous step's kills
    expect(run.gold).toBe(35);
  });
});
