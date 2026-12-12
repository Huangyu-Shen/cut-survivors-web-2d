// Plan U2/KTD7: the damage breakdown aggregates the real record by card, keeps
// unbound slots as `slot:<index>`, marks sealed cards and sorts for display.
import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, DIFFICULTY, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING, ENEMIES, LAYERS, LOOT,
  XP_CURVE, allCards,
} from '../../../src/content';
import { createRun, damageBreakdown, recordHit, stepRun, type Run } from '../../../src/game';
import type { EnemyInstance } from '../../../src/game/enemies/runtime';

const CARDS = allCards();
const CARD = (id: string) => CARDS.find(card => card.id === id)!;
const chaser = ENEMIES.find(enemy => enemy.id === 'chaser')!;
const ZERO = { x: 0, y: 0 };

function arena(held: readonly string[]): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 7, xpCurve: XP_CURVE, cards: CARDS, enemies: ENEMIES,
    bossDefs: BOSSES, bossScaling: BOSS_SCALING, difficulty: DIFFICULTY, bullets: BULLETS, combat: COMBAT_TUNING, loot: LOOT,
    cutMoves: CUT_MOVES, cutTuning: CUT_TUNING,
  });
  run.cardStates.length = 0;
  run.player.hp = run.player.maxHp = 1e9;
  for (const id of held) run.cardStates.push({ card: CARD(id), level: 0, source: run.cardStates.length, wait: 0 });
  return run;
}

function placeEnemy(run: Run): EnemyInstance {
  const enemy: EnemyInstance = {
    kind: chaser.id, ai: chaser.ai, x: 100, y: 0, hp: 1e6, radius: 12, speed: 0, damage: 0, armor: 0,
    flash: 0, windup: 0, chargeTimer: 0,
  };
  run.enemies.enemies.push(enemy);
  return enemy;
}

describe('damage breakdown (U2/KTD7)', () => {
  it('aggregates a real stepRun hit under its card and marks a sealed card', () => {
    const run = arena(['w_homing']);
    const enemy = placeEnemy(run);
    for (let i = 0; i < 120 && enemy.hp === 1e6; i++) stepRun(run, ZERO, 1 / 60);
    const dealt = 1e6 - enemy.hp;
    expect(dealt).toBeGreaterThan(0);

    const summary = damageBreakdown(run);
    expect(summary.total).toBeCloseTo(dealt, 9);
    expect(summary.rows).toHaveLength(1);
    expect(summary.rows[0]!.cardId).toBe('w_homing');
    expect(summary.rows[0]!.effective).toBeCloseTo(dealt, 9);
    expect(summary.rows[0]!.share).toBeCloseTo(1, 9);
    expect(summary.rows[0]!.sealed).toBe(false);

    run.cards.sealed.push('w_homing');
    expect(damageBreakdown(run).rows[0]!.sealed).toBe(true);
  });

  it('sorts by effective damage, keeps unbound slots and omits sources with no hits', () => {
    const run = arena(['w_homing', 'p_might']);
    recordHit(run.damageRecord, 0, { effective: 30, overkill: 5 });
    recordHit(run.damageRecord, 1, { effective: 30, overkill: 1 });
    recordHit(run.damageRecord, 3, { effective: 60, overkill: 0 });

    const summary = damageBreakdown(run);
    expect(summary.total).toBe(120);
    expect(summary.rows.map(row => row.key)).toEqual(['slot:3', 'p_might', 'w_homing']);
    const slot = summary.rows.find(row => row.key === 'slot:3')!;
    expect(slot.cardId).toBeUndefined();
    expect(slot.share).toBeCloseTo(0.5, 9);
    expect(slot.sealed).toBe(false);
    expect(summary.rows.find(row => row.cardId === 'w_homing')!.overkill).toBe(5);
  });

  it('returns an empty ranking before any hit', () => {
    expect(damageBreakdown(arena([]))).toEqual({ total: 0, rows: [] });
  });
});
