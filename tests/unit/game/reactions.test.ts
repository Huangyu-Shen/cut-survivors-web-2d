// Hit-reaction dispatch (plan U5/KTD5): real HP loss and shield crossing the threshold
// each fire the matching ready card through launch in the same step. Covers AE2, AE5.
import { describe, expect, it } from 'vitest';
import { BULLETS, CHARACTERS, COMBAT_TUNING, ENEMIES, LAYERS, LOOT, PICKUP_TUNING, XP_CURVE } from '../../../src/content';
import { createRun, refreshRunStats, stepRun, type Run } from '../../../src/game/world/run';
import { buildCardStates, cardBonuses } from '../../../src/game/cards';
import { fillField } from '../../../src/game/combat/bullets';
import { queueHeroHit, resolveHeroStepHit } from '../../../src/game/combat/hero';
import { cleanupDead } from '../../../src/game/enemies/runtime';
import { reactionOf, reactionShot } from '../../../src/game/combat/reactions';
import { legacyCards } from '../../fixtures/legacy-cards';

const CARDS = legacyCards();
const def = ENEMIES[0]!;
/** Retaliation numbers come from the card table, so retuning the row keeps this test honest. */
const RETALIATE = CARDS.find(c => c.id === 'w_retaliate')!;
const RETALIATE_L1 = RETALIATE.levels[0]!;
const RETALIATE_L5 = RETALIATE.levels[RETALIATE.levels.length - 1]!;
const RETALIATE_HIT = RETALIATE_L1.damage!;

function arena(held: string[], enemies: [number, number][] = []): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 1, xpCurve: XP_CURVE, cards: CARDS,
    enemies: ENEMIES, bullets: BULLETS, loot: LOOT, combat: COMBAT_TUNING, pickupTuning: PICKUP_TUNING,
  });
  run.cardStates = buildCardStates(held, CARDS);
  refreshRunStats(run);
  for (const [x, y] of enemies) {
    run.enemies.enemies.push({ kind: def.id, ai: def.ai, x, y, hp: 1000, radius: 12, speed: 100, damage: 0, armor: 0, flash: 0, windup: 0, chargeTimer: 0 });
  }
  return run;
}

function forceRng(run: Run, value: number): void {
  (run as unknown as { rng: () => number }).rng = () => value;
}

/** Lands one incoming hit through the real Phase-4 resolver, with the grid fresh. */
function breakShield(run: Run, damage: number): void {
  fillField(run.field, run.enemies, run.player.x, run.player.y);
  queueHeroHit(run, damage, 'test');
  resolveHeroStepHit(run);
}

describe('reactionOf is data-driven', () => {
  it('maps trigger templates to hpLoss and shieldBreakThreshold rows to shieldBreak', () => {
    const retaliate = CARDS.find(c => c.id === 'w_retaliate')!;
    const shieldbreak = CARDS.find(c => c.id === 'p_shieldbreak')!;
    const homing = CARDS.find(c => c.id === 'w_homing')!;
    expect(reactionOf(retaliate, retaliate.levels[0]!)).toBe('hpLoss');
    expect(reactionOf(shieldbreak, shieldbreak.levels[0]!)).toBe('shieldBreak');
    expect(reactionOf(homing, homing.levels[0]!)).toBeNull();
  });

  it('reactionShot builds a hero-centred instant burst scaled by the passives', () => {
    const shieldbreak = CARDS.find(c => c.id === 'p_shieldbreak')!;
    const state = { card: shieldbreak, level: 0, source: 0, wait: 0 };
    const plain = reactionShot(state, cardBonuses([]), 0, () => 0, 1, 3, 4);
    expect(plain.speed).toBe(0);
    expect(plain.range).toBe(shieldbreak.levels[0]!.radius);
    expect(plain.damage).toBe(shieldbreak.levels[0]!.damage);
    expect([plain.x, plain.y]).toEqual([3, 4]);
  });
});

describe('shield-break reaction (Covers AE2.)', () => {
  it('fires once when 25 damage breaks a 20 shield, then never on 0 shield', () => {
    const run = arena(['p_shieldbreak'], [[50, 0]]);
    run.player.shield = 20; run.player.maxShield = 20;
    const e = run.enemies.enemies[0]!;
    breakShield(run, 25);
    expect(run.player.shield).toBe(0);
    expect(e.hp).toBeLessThan(1000);
    expect(run.cardStates[0]!.wait).toBeCloseTo(1.0);
    const hpAfter = e.hp;
    for (let i = 0; i < 300; i++) stepRun(run, { x: 0, y: 0 }, 1 / 60);
    expect(e.hp).toBe(hpAfter);
    expect(run.player.shield).toBe(0);
  });

  it('does not fire when the shield survives above the threshold', () => {
    const run = arena(['p_shieldbreak'], [[50, 0]]);
    run.player.shield = 50; run.player.maxShield = 50;
    breakShield(run, 20);
    expect(run.player.shield).toBe(30);
    expect(run.enemies.enemies[0]!.hp).toBe(1000);
    expect(run.cardStates[0]!.wait).toBeLessThanOrEqual(0);
  });

  it('respects the cooldown: a second break while waiting does not fire, the next ready one does', () => {
    const run = arena(['p_shieldbreak'], [[50, 0]]);
    const e = run.enemies.enemies[0]!;
    run.player.shield = 20; run.player.maxShield = 20;
    breakShield(run, 25);
    const hpFirst = e.hp;
    expect(hpFirst).toBeLessThan(1000);
    // Break again immediately while wait > 0.
    run.player.shield = 20;
    breakShield(run, 25);
    expect(e.hp).toBe(hpFirst);
    // Let the cooldown run out, then break again.
    for (let i = 0; i < 72; i++) stepRun(run, { x: 0, y: 0 }, 1 / 60);
    run.player.shield = 20;
    breakShield(run, 25);
    expect(e.hp).toBeLessThan(hpFirst);
  });

  it('a dodged hit triggers neither hook', () => {
    const run = arena(['p_shieldbreak', 'p_evasion'], [[50, 0]]);
    forceRng(run, 0);
    run.player.shield = 20; run.player.maxShield = 20;
    breakShield(run, 25);
    expect(run.player.shield).toBe(20);
    expect(run.enemies.enemies[0]!.hp).toBe(1000);
  });

  it('the default shield hook can be overridden and sees the right before/after', () => {
    const run = arena(['p_shieldbreak'], [[50, 0]]);
    run.player.shield = 20; run.player.maxShield = 20;
    let captured: [number, number] | null = null;
    run.onHeroShieldDamage = (_r, before, after) => { captured = [before, after]; };
    breakShield(run, 25);
    expect(captured).toEqual([20, 0]);
    // Overridden hook means no burst fired.
    expect(run.enemies.enemies[0]!.hp).toBe(1000);
  });

  it('a burst killed enemy is cleaned and recorded in the same step (order regression)', () => {
    const run = arena(['p_shieldbreak'], [[50, 0]]);
    run.enemies.enemies[0]!.hp = 5;
    run.player.shield = 20; run.player.maxShield = 20;
    breakShield(run, 25);
    expect(run.enemies.enemies[0]!.hp).toBeLessThanOrEqual(0);
    cleanupDead(run.enemies, run.enemyDefs, 1, 1);
    expect(run.enemies.killsThisStep).toHaveLength(1);
  });
});

describe('hp-loss reaction (Covers AE5.)', () => {
  it('Covers AE5. a fully absorbed hit keeps retaliation ready, a real HP hit fires it in the same step', () => {
    const run = arena(['w_retaliate'], [[50, 0]]);
    const e = run.enemies.enemies[0]!;
    run.player.shield = 30; run.player.maxShield = 30;
    // 20 points disappear into the shield: no HP loss, no burst, cooldown untouched (AE5 first half).
    breakShield(run, 20);
    expect(run.player.shield).toBe(10);
    expect(run.player.hp).toBe(run.player.maxHp);
    expect(e.hp).toBe(1000);
    expect(run.cardStates[0]!.wait).toBe(0);
    // A hit that gets past the remaining shield costs real HP, so the ready card bursts at once (AE5 second half).
    run.player.safeFor = 0; // the post-hit invulnerability window has passed
    breakShield(run, 25);
    expect(run.player.hp).toBeLessThan(run.player.maxHp);
    expect(e.hp).toBe(1000 - RETALIATE_HIT);
    expect(run.cardStates[0]!.wait).toBeCloseTo(RETALIATE_L1.cooldown!);
  });

  it('respects its cooldown: a real hit while waiting does not burst, the next ready one does', () => {
    const run = arena(['w_retaliate'], [[50, 0]]);
    const e = run.enemies.enemies[0]!;
    run.player.shield = 0;
    breakShield(run, 25);
    expect(e.hp).toBe(1000 - RETALIATE_HIT);
    // Real damage again while the card is waiting: no second burst.
    run.player.safeFor = 0;
    breakShield(run, 25);
    expect(e.hp).toBe(1000 - RETALIATE_HIT);
    expect(run.cardStates[0]!.wait).toBeCloseTo(RETALIATE_L1.cooldown!);
    // Let the 2.5 s cooldown run out through the real step loop, then take a real hit again.
    for (let i = 0; i < 160; i++) stepRun(run, { x: 0, y: 0 }, 1 / 60);
    run.player.safeFor = 0;
    breakShield(run, 25);
    expect(e.hp).toBe(1000 - RETALIATE_HIT * 2);
  });

  it('level 1 bursts with its row damage inside its row radius and level 5 grows both', () => {
    for (const row of [RETALIATE_L1, RETALIATE_L5]) {
      const run = arena(['w_retaliate'], [[row.radius! - 10, 0]]);
      run.cardStates[0]!.level = RETALIATE.levels.indexOf(row);
      run.player.shield = 0;
      breakShield(run, 25);
      expect(run.enemies.enemies[0]!.hp, `level ${run.cardStates[0]!.level + 1} damage`).toBe(1000 - row.damage!);
    }
    // The radius really grows: outside level 1, inside level 5.
    const gapSpot = RETALIATE_L1.radius! + 30;
    const short = arena(['w_retaliate'], [[gapSpot, 0]]);
    short.player.shield = 0;
    breakShield(short, 25);
    expect(short.enemies.enemies[0]!.hp).toBe(1000);
    const long = arena(['w_retaliate'], [[gapSpot, 0]]);
    long.cardStates[0]!.level = 4;
    long.player.shield = 0;
    breakShield(long, 25);
    expect(long.enemies.enemies[0]!.hp).toBe(1000 - RETALIATE_L5.damage!);
  });

  it('p_area widens the retaliation radius', () => {
    const reach = RETALIATE_L1.radius! + 10;
    const plain = arena(['w_retaliate'], [[reach, 0]]);
    plain.player.shield = 0;
    breakShield(plain, 25);
    expect(plain.enemies.enemies[0]!.hp).toBe(1000);
    const wide = arena(['w_retaliate', 'p_area'], [[reach, 0]]);
    wide.player.shield = 0;
    breakShield(wide, 25);
    expect(wide.enemies.enemies[0]!.hp).toBe(1000 - RETALIATE_HIT);
  });

  it('a dodged hit triggers neither the HP hook nor the retaliation', () => {
    const run = arena(['w_retaliate', 'p_evasion'], [[50, 0]]);
    forceRng(run, 0);
    run.player.shield = 0;
    breakShield(run, 25);
    expect(run.player.hp).toBe(run.player.maxHp);
    expect(run.enemies.enemies[0]!.hp).toBe(1000);
    expect(run.cardStates[0]!.wait).toBe(0);
  });
});