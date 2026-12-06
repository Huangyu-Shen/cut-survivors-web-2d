import { describe, expect, it } from 'vitest';
import { BULLETS, CHARACTERS, ENEMIES, LAYERS, LOOT, XP_CURVE, allCards } from '../../../src/content';
import { createRun, type Run } from '../../../src/game';
import { fillField, launch, stepBullets } from '../../../src/game/combat/bullets';
import type { Shot } from '../../../src/game/cards';

const def = ENEMIES[0]!;

function arena(at: [number, number][]): Run {
  const run = createRun({ character: CHARACTERS[0]!, layers: LAYERS, seed: 1, xpCurve: XP_CURVE, cards: allCards(), enemies: ENEMIES, bullets: BULLETS, loot: LOOT });
  run.cardStates.length = 0;
  for (const [x, y] of at) run.enemies.enemies.push({ kind: def.id, ai: def.ai, x, y, hp: 100, radius: 12, speed: 0, damage: 0, armor: 0, flash: 0, windup: 0, chargeTimer: 0 });
  return run;
}

const shot = (over: Partial<Shot>): Shot => ({ x: 0, y: 0, dx: 1, dy: 0, speed: 600, range: 800, damage: 10, pierce: 1, homing: false, source: 0, ...over });

function fly(run: Run, shots: Shot[], seconds: number): void {
  fillField(run.field, run.enemies, 0, 0);
  launch(run, run.field, shots);
  for (let i = 0; i < seconds * 60; i++) stepBullets(run, run.field, BULLETS, 1 / 60);
}

describe('bullets in flight', () => {
  it('hits nothing at the start but reaches an enemy down the line after flying', () => {
    const run = arena([[300, 0]]);
    launch(run, run.field, [shot({})]);
    expect(run.enemies.enemies[0]!.hp).toBe(100);
    fly(run, [], 1);
    expect(run.enemies.enemies[0]!.hp).toBe(90);
  });

  it('stops at its range and misses what lies beyond', () => {
    const run = arena([[500, 0]]);
    fly(run, [shot({ range: 200 })], 2);
    expect(run.enemies.enemies[0]!.hp).toBe(100);
    expect(run.bullets).toHaveLength(0);
  });

  it('passes through as many enemies as its pierce and no more', () => {
    const run = arena([[100, 0], [200, 0], [300, 0]]);
    fly(run, [shot({ pierce: 2 })], 2);
    expect(run.enemies.enemies.map(e => e.hp)).toEqual([90, 90, 100]);
  });

  it('turns toward an enemy off to the side when homing, and flies past it when not', () => {
    const homing = arena([[300, 150]]);
    fly(homing, [shot({ homing: true })], 2);
    expect(homing.enemies.enemies[0]!.hp).toBe(90);
    const straight = arena([[300, 150]]);
    fly(straight, [shot({})], 2);
    expect(straight.enemies.enemies[0]!.hp).toBe(100);
  });

  it('hits everything inside an area shot at once', () => {
    const run = arena([[50, 0], [0, 80], [400, 0]]);
    fillField(run.field, run.enemies, 0, 0);
    launch(run, run.field, [shot({ speed: 0, range: 120 })]);
    expect(run.enemies.enemies.map(e => e.hp)).toEqual([90, 90, 100]);
  });
});
