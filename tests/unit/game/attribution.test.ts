// Plan U7/KTD7: attribution must survive more than the initial 32 slots, bind card
// ids at run creation and card gain, keep sealed cards counting on their own row,
// and put bomb damage into its own bucket without changing its settlement.
import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING, ENEMIES, LAYERS, LOOT,
  PICKUP_TUNING, XP_CURVE, 
} from '../../../src/content';
import {
  createRun, damageBreakdown, damageEnemy, sealOwnedCard, sealUnownedCard, spawnPickup, stepPickups, stepRun, type Run,
} from '../../../src/game';
import { addOwnedCard } from '../../../src/game/cards';
import type { EnemyInstance } from '../../../src/game/enemies/runtime';
import { legacyCards } from '../../fixtures/legacy-cards';

const CARDS = legacyCards();
const CARD = (id: string) => CARDS.find(card => card.id === id)!;
const chaser = ENEMIES.find(enemy => enemy.id === 'chaser')!;
const ZERO = { x: 0, y: 0 };

function arena(cards: readonly string[] = []): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 7, xpCurve: XP_CURVE, cards: CARDS, enemies: ENEMIES,
    bossDefs: BOSSES, bossScaling: BOSS_SCALING, bullets: BULLETS, combat: COMBAT_TUNING, loot: LOOT,
    cutMoves: CUT_MOVES, cutTuning: CUT_TUNING, pickupTuning: PICKUP_TUNING,
  });
  run.player.hp = run.player.maxHp = 1e9;
  if (cards.length > 0) {
    run.cardStates.length = 0;
    for (const id of cards) run.cardStates.push({ card: CARD(id), level: 0, source: run.cardStates.length, wait: 0 });
  }
  return run;
}

function placeEnemy(run: Run, x: number, hp: number, elite = false, maxHp = hp): EnemyInstance {
  const enemy: EnemyInstance = {
    kind: chaser.id, ai: chaser.ai,
    x, y: 0, hp, maxHp, radius: 12, speed: 0, damage: 0, armor: 0,
    flash: 0, windup: 0, chargeTimer: 0,
    ...(elite ? { elite: 'hunter' as const } : {}),
  };
  run.enemies.enemies.push(enemy);
  return enemy;
}

function sumRows(run: Run): number {
  return damageBreakdown(run).rows.reduce((sum, row) => sum + row.effective, 0);
}

describe('damage attribution (U7/KTD7)', () => {
  it('binds the starting weapon at creation and every gained card to its source slot', () => {
    const run = arena();
    expect(run.damageRecord.keys[0]).toBe('w_homing');
    addOwnedCard(run, 'w_chain', CARDS, run.cardStates);
    expect(run.damageRecord.keys[run.cardStates[1]!.source]).toBe('w_chain');
  });

  it('records real stepRun hits from more than the old 32 source slots', () => {
    const run = arena(['w_homing']);
    run.cardStates.length = 0;
    for (let i = 0; i < 34; i++) run.cardStates.push({ card: CARD('w_homing'), level: 0, source: i, wait: 0 });
    const dummy = placeEnemy(run, 60, 1e9);
    for (let i = 0; i < 180; i++) stepRun(run, ZERO, 1 / 60);

    expect(dummy.hp).toBeLessThan(1e9);
    expect(run.damageRecord.effective.length).toBeGreaterThanOrEqual(34);
    expect(run.damageRecord.hits[33]).toBeGreaterThan(0);
    expect(run.damageRecord.effective[33]).toBeGreaterThan(0);

    const summary = damageBreakdown(run);
    // All 34 states hold the same card, so they merge into one row by card id (KTD7).
    expect(summary.rows).toHaveLength(1);
    expect(summary.rows[0]!.cardId).toBe('w_homing');
    expect(summary.total).toBeCloseTo(sumRows(run), 6);
    expect(summary.total).toBeGreaterThanOrEqual(1e9 - dummy.hp);
  });

  it('keeps the starting weapon and a sealed card on separate rows, still accumulating after the cut', () => {
    const run = arena();
    addOwnedCard(run, 'w_chain', CARDS, run.cardStates);
    const dummy = placeEnemy(run, 60, 1e9);
    for (let i = 0; i < 180; i++) stepRun(run, ZERO, 1 / 60);
    const dummyLoss = 1e9 - dummy.hp;
    const before = damageBreakdown(run);
    const homingBefore = before.rows.find(row => row.cardId === 'w_homing')!;
    const chainBefore = before.rows.find(row => row.cardId === 'w_chain')!;
    expect(homingBefore.effective).toBeGreaterThan(0);
    expect(chainBefore.effective).toBeGreaterThan(0);
    expect(chainBefore.sealed).toBe(false);
    expect(before.total).toBeCloseTo(sumRows(run), 6);
    expect(before.total).toBeGreaterThanOrEqual(dummyLoss);

    sealOwnedCard(run, 'w_chain');
    for (let i = 0; i < 180; i++) stepRun(run, ZERO, 1 / 60);
    const after = damageBreakdown(run);
    expect(after.rows.find(row => row.cardId === 'w_homing')!.sealed).toBe(false);
    const chainAfter = after.rows.find(row => row.cardId === 'w_chain')!;
    expect(chainAfter.sealed).toBe(true);
    expect(chainAfter.effective).toBeGreaterThan(chainBefore.effective);
    expect(after.total).toBeCloseTo(sumRows(run), 6);
    expect(1e9 - dummy.hp).toBeGreaterThan(dummyLoss);
  });

  it('books bomb damage in its own bucket without changing the enemies it settles', () => {
    const run = arena();
    const elite = placeEnemy(run, 80, 1000, true);
    const trash = placeEnemy(run, -80, 40);
    const fraction = run.pickupTuning!.bombEliteHpFraction;
    spawnPickup(run, 'bomb', run.player.x, run.player.y, fraction);
    stepPickups(run, 1 / 60);

    // The old settlement is untouched: elites lose the authored fraction, trash dies.
    expect(elite.hp).toBe(1000 - Math.round(1000 * fraction));
    expect(trash.hp).toBe(0);
    expect(run.damageRecord.bomb.hits).toBe(2);
    // Effective is the HP the bomb actually removed: the elite's lost HP plus the executed trash.
    expect(run.damageRecord.bomb.effective).toBe(1000 - elite.hp + 40);
    expect(run.damageRecord.bomb.overkill).toBe(0);

    const summary = damageBreakdown(run);
    const bomb = summary.rows.find(row => row.key === 'bomb')!;
    expect(bomb.cardId).toBeUndefined();
    expect(bomb.sealed).toBe(false);
    expect(bomb.effective).toBe(run.damageRecord.bomb.effective);
    expect(summary.total).toBeCloseTo(sumRows(run), 6);
  });

  it('records exactly one cut history entry per cut primitive', () => {
    const run = arena();
    addOwnedCard(run, 'w_chain', CARDS, run.cardStates);
    sealOwnedCard(run, 'w_chain');
    expect(run.telemetry.cutsHistory).toHaveLength(1);
    expect(run.telemetry.cutsHistory[0]).toMatchObject({
      cardId: 'w_chain', school: 'precision', layerIndex: 0, owned: true,
    });

    sealUnownedCard(run, CARD('w_fan'));
    expect(run.telemetry.cutsHistory).toHaveLength(2);
    expect(run.telemetry.cutsHistory[1]).toMatchObject({
      cardId: 'w_fan', school: 'barrage', layerIndex: 0, owned: false,
    });
  });

  it('rounds an elite bomb overshoot into overkill, never below zero hp', () => {
    const run = arena();
    const elite = placeEnemy(run, 80, 1, true, 1000);
    const fraction = run.pickupTuning!.bombEliteHpFraction;
    const dmg = Math.round(1000 * fraction);
    spawnPickup(run, 'bomb', run.player.x, run.player.y, fraction);
    stepPickups(run, 1 / 60);
    expect(elite.hp).toBe(0);
    expect(run.damageRecord.bomb.effective).toBe(1);
    expect(run.damageRecord.bomb.overkill).toBe(dmg - 1);
    expect(run.damageRecord.bomb.hits).toBe(1);
  });
});

describe('kills and card age per source (Area H)', () => {
  it('counts a kill once, for the blow that took a living enemy down', () => {
    const run = arena(['w_homing']);
    const enemy = placeEnemy(run, 100, 10);
    damageEnemy(run, enemy, 100, 0);
    damageEnemy(run, enemy, 100, 0); // the corpse, before cleanup
    expect(run.damageRecord.kills[0]).toBe(1);
    expect(run.damageRecord.hits[0]).toBe(2);
    expect(damageBreakdown(run).rows[0]).toMatchObject({ kills: 1, hits: 2 });
  });

  it('keeps kills through growth and stamps a gained card with the time', () => {
    const run = arena(['w_homing']);
    damageEnemy(run, placeEnemy(run, 100, 1), 100, 0);
    damageEnemy(run, placeEnemy(run, 100, 1), 100, 70);
    expect(run.damageRecord.kills[0]).toBe(1);
    expect(run.damageRecord.kills[70]).toBe(1);
    run.clock.elapsed = 42;
    addOwnedCard(run, 'w_chain', CARDS, run.cardStates);
    expect(run.damageRecord.since[run.cardStates[1]!.source]).toBe(42);
  });
});
