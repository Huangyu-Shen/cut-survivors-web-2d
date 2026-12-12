// 命中后的附带效果（击退、减速、叠层标记、金币、护盾）：区域和弹道必须走同一套规则。
import { describe, expect, it } from 'vitest';
import { BULLETS, CHARACTERS, COMBAT_TUNING, ENEMIES, LAYERS, LOOT, XP_CURVE, allCards } from '../../../src/content';
import { createRun, type Run } from '../../../src/game';
import { fillField, launch, stepBullets } from '../../../src/game/combat/bullets';
import type { Shot } from '../../../src/game/cards';

const def = ENEMIES[0]!;

function arena(at: [number, number][]): Run {
  const run = createRun({ character: CHARACTERS[0]!, layers: LAYERS, seed: 1, xpCurve: XP_CURVE, cards: allCards(), enemies: ENEMIES, bullets: BULLETS, loot: LOOT, combat: COMBAT_TUNING });
  run.cardStates.length = 0;
  for (const [x, y] of at) run.enemies.enemies.push({ kind: def.id, ai: def.ai, x, y, hp: 1000, radius: 12, speed: 0, damage: 0, armor: 0, flash: 0, windup: 0, chargeTimer: 0 });
  return run;
}

const area = (over: Partial<Shot>): Shot => ({ x: 0, y: 0, dx: 1, dy: 0, speed: 0, range: 120, damage: 10, pierce: 1, homing: false, source: 0, ...over });
const flying = (over: Partial<Shot>): Shot => ({ x: 0, y: 0, dx: 1, dy: 0, speed: 600, range: 800, damage: 10, pierce: 1, homing: false, source: 0, ...over });

function fire(run: Run, shot: Shot, seconds = 0): void {
  fillField(run.field, run.enemies, 0, 0);
  launch(run, run.field, [shot]);
  for (let i = 0; i < seconds * 60; i++) stepBullets(run, run.field, BULLETS, 1 / 60);
}

describe('area hit effects stay as they were', () => {
  it('push slides the enemy away from the centre by exactly the push distance', () => {
    const run = arena([[50, 0]]);
    fire(run, area({ push: 30 }));
    expect(run.enemies.enemies[0]!.x).toBeCloseTo(80, 6);
  });

  it('a pull never carries the enemy past the centre', () => {
    const run = arena([[20, 0]]);
    fire(run, area({ push: -100 }));
    expect(run.enemies.enemies[0]!.x).toBeCloseTo(0, 6);
  });

  it('slow marks the enemy with the share and the duration', () => {
    const run = arena([[50, 0]]);
    fire(run, area({ slow: 0.4, slowFor: 2 }));
    const e = run.enemies.enemies[0]!;
    expect([e.slowBy, e.slowLeft]).toEqual([0.4, 2]);
  });

  it('slow without a duration uses the default slow time', () => {
    const run = arena([[50, 0]]);
    fire(run, area({ slow: 0.4 }));
    expect(run.enemies.enemies[0]!.slowLeft).toBe(COMBAT_TUNING.defaultSlowSeconds);
  });

  it('a full mark stack bursts once and starts over', () => {
    const run = arena([[50, 0]]);
    const e = run.enemies.enemies[0]!;
    const mark = { max: 2, damage: 100 };
    const lost = () => 1000 - e.hp;
    fire(run, area({ mark }));
    const plain = lost();
    fire(run, area({ mark }));
    expect(lost() - plain * 2).toBe(100);
    expect(e.marks?.[0]).toBe(0);
    const burst = lost();
    fire(run, area({ mark }));
    expect(lost() - burst).toBe(plain);
  });

  it('gold per hit drops a pickup per enemy and stops at the purse limit', () => {
    const run = arena([[50, 0], [60, 0], [70, 0]]);
    const before = run.pickups.length;
    fire(run, area({ goldPerHit: 5, purse: { left: 8 } }));
    expect(run.pickups.length - before).toBe(2);
  });

  it('shield lifts the hero shield but never above its cap', () => {
    const run = arena([[50, 0]]);
    run.player.shield = 0;
    fire(run, area({ shield: 50, shieldCap: 20 }));
    expect(run.player.shield).toBe(20);
  });

  it('a boss is never pushed', () => {
    const run = arena([[50, 0]]);
    run.enemies.enemies[0]!.boss = true;
    fire(run, area({ push: 30 }));
    expect(run.enemies.enemies[0]!.x).toBe(50);
  });
});

describe('flying shots settle the same effects', () => {
  it('slow marks the enemy it hits with the default slow time', () => {
    const run = arena([[200, 0]]);
    fire(run, flying({ slow: 0.3 }), 1);
    const e = run.enemies.enemies[0]!;
    expect([e.slowBy, e.slowLeft]).toEqual([0.3, COMBAT_TUNING.defaultSlowSeconds]);
  });

  it('push shoves an ordinary enemy along the flight and leaves a boss alone', () => {
    const run = arena([[200, 0]]);
    fire(run, flying({ push: 25, pierce: 1 }), 1);
    expect(run.enemies.enemies[0]!.x).toBeGreaterThan(200);
    const bossRun = arena([[200, 0]]);
    bossRun.enemies.enemies[0]!.boss = true;
    fire(bossRun, flying({ push: 25 }), 1);
    expect(bossRun.enemies.enemies[0]!.x).toBe(200);
  });

  it('a blade without effects behaves exactly as before', () => {
    const plain = arena([[200, 0]]);
    fire(plain, flying({}), 1);
    const withEmpty = arena([[200, 0]]);
    fire(withEmpty, flying({ push: 0, slow: 0 }), 1);
    expect(withEmpty.enemies.enemies[0]!.hp).toBe(plain.enemies.enemies[0]!.hp);
    expect(withEmpty.enemies.enemies[0]!.slowBy).toBeUndefined();
    expect(withEmpty.bullets[0]?.effects).toBeUndefined();
  });

  it('gold per hit drops only for non-attachments and only up to the purse', () => {
    const run = arena([[200, 0], [260, 0]]);
    const before = run.pickups.length;
    fire(run, flying({ goldPerHit: 5, purse: { left: 5 }, pierce: 2 }), 1);
    expect(run.pickups.length - before).toBe(1);
  });
});
