import { describe, expect, it } from 'vitest';
import { BULLETS, CHARACTERS, COMBAT_TUNING, ENEMIES, LAYERS, LOOT, XP_CURVE, allCards } from '../../../src/content';
import { createRun, type Run } from '../../../src/game';
import { fillField, launch, stepBullets } from '../../../src/game/combat/bullets';
import type { Shot } from '../../../src/game/cards';

const def = ENEMIES[0]!;

function arena(at: [number, number][]): Run {
  const run = createRun({ character: CHARACTERS[0]!, layers: LAYERS, seed: 1, xpCurve: XP_CURVE, cards: allCards(), enemies: ENEMIES, bullets: BULLETS, loot: LOOT, combat: COMBAT_TUNING });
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

describe('area shot extras (U3)', () => {
  it('cuts only the arc in front, and counts an enemy on the centre as inside', () => {
    const run = arena([[100, 0], [Math.cos(0.6) * 100, Math.sin(0.6) * 100], [-100, 0], [Math.cos(0.8) * 100, Math.sin(0.8) * 100], [0, 0]]);
    fillField(run.field, run.enemies, 0, 0);
    launch(run, run.field, [shot({ speed: 0, range: 140, arc: 1.4 })]);
    expect(run.enemies.enemies.map(e => e.hp)).toEqual([90, 90, 100, 100, 90]);
  });

  it('bursts a mark on the third hit and resets the count', () => {
    const run = arena([[50, 0]]);
    fillField(run.field, run.enemies, 0, 0);
    const s = shot({ speed: 0, range: 120, damage: 10, mark: { max: 3, damage: 16 } });
    launch(run, run.field, [s]);
    launch(run, run.field, [s]);
    expect(run.enemies.enemies[0]!.hp).toBe(80);
    launch(run, run.field, [s]);
    expect(run.enemies.enemies[0]!.hp).toBe(54);
    expect(run.enemies.enemies[0]!.marks?.[0]).toBe(0);
    launch(run, run.field, [s]);
    expect(run.enemies.enemies[0]!.hp).toBe(44);
    expect(run.enemies.enemies[0]!.marks?.[0]).toBe(1);
  });

  it('keeps the marks of two enemies and two sources apart', () => {
    const run = arena([[50, 0], [300, 0]]);
    fillField(run.field, run.enemies, 0, 0);
    const s = shot({ speed: 0, range: 120, damage: 10, mark: { max: 3, damage: 16 } });
    for (let i = 0; i < 3; i++) launch(run, run.field, [s]);
    expect(run.enemies.enemies.map(e => e.hp)).toEqual([54, 100]);
    expect(run.enemies.enemies[1]!.marks).toBeUndefined();
    launch(run, run.field, [{ ...s, source: 1 }]);
    const a = run.enemies.enemies[0]!;
    expect(a.hp).toBe(44);
    expect(a.marks?.[0]).toBe(0);
    expect(a.marks?.[1]).toBe(1);
  });

  it('drops one gold pickup per enemy hit', () => {
    const run = arena([[50, 0], [0, 60]]);
    fillField(run.field, run.enemies, 0, 0);
    launch(run, run.field, [shot({ speed: 0, range: 120, goldPerHit: 3 })]);
    const gold = run.pickups.filter(p => p.kind === 'gold');
    expect(gold).toHaveLength(2);
    for (const g of gold) expect(g.value).toBe(3);
  });

  it('Covers AE1. debt blade: a whiff costs nothing, a hit spends gold once and scales with the gold before the swing', () => {
    const run = arena([[50, 0], [0, 60]]);
    run.gold = 100;
    fillField(run.field, run.enemies, 0, 0);
    const swing = shot({ speed: 0, range: 110, damage: 0, goldPct: 0.35, goldCost: 150 });
    launch(run, run.field, [{ ...swing, x: 2000, y: 2000 }]);
    expect(run.gold).toBe(100);
    launch(run, run.field, [swing]);
    expect(run.enemies.enemies.map(e => e.hp)).toEqual([65, 65]);
    expect(run.gold).toBe(0);
    for (const e of run.enemies.enemies) e.hp = 100;
    launch(run, run.field, [swing]);
    expect(run.enemies.enemies.map(e => e.hp)).toEqual([100, 100]);
    expect(run.gold).toBe(0);
  });

  it('records debt blade damage on its own slot', () => {
    const run = arena([[50, 0]]);
    run.gold = 100;
    fillField(run.field, run.enemies, 0, 0);
    launch(run, run.field, [shot({ speed: 0, range: 110, damage: 0, goldPct: 0.35, goldCost: 150, source: 2 })]);
    expect(run.damageRecord.effective[2]).toBeCloseTo(35);
  });
});

describe('wide and armour-piercing blades (U3)', () => {
  it('a wide beam hits an enemy off the centre line that a plain blade misses', () => {
    // Offset 27 sits inside the width-32 reach (12 + 16) but outside the plain reach (12 + 8).
    const wide = arena([[300, 27]]);
    fly(wide, [shot({ width: 32 })], 1);
    expect(wide.enemies.enemies[0]!.hp).toBe(90);
    const plain = arena([[300, 27]]);
    fly(plain, [shot({})], 1);
    expect(plain.enemies.enemies[0]!.hp).toBe(100);
  });

  it('ignores the share of armour it is told to pierce', () => {
    const pen = arena([[300, 0]]);
    pen.enemies.enemies[0]!.armor = 10;
    fly(pen, [shot({ damage: 40, armorPen: 0.3 })], 1);
    expect(pen.enemies.enemies[0]!.hp).toBe(100 - 33);
    const plain = arena([[300, 0]]);
    plain.enemies.enemies[0]!.armor = 10;
    fly(plain, [shot({ damage: 40 })], 1);
    expect(plain.enemies.enemies[0]!.hp).toBe(100 - 30);
  });
});

describe('erase clears enemy bullets (U7)', () => {
  const enemyShot = (x: number) => ({ x, y: 0, dx: 1, dy: 0, speed: 100, left: 500, radius: 6, damage: 5 });

  it('Covers AE3. hurts a melee enemy even when there are zero enemy bullets', () => {
    const run = arena([[50, 0]]);
    fillField(run.field, run.enemies, 0, 0);
    launch(run, run.field, [shot({ speed: 0, range: 200, damage: 12, clearMax: 12 })]);
    expect(run.enemies.enemies[0]!.hp).toBe(100 - 12);
    expect(run.enemyShots).toHaveLength(0);
  });

  it('Covers AE3. level 1 clears at most 12 inside the radius, keeps the rest, and still hurts enemies', () => {
    const run = arena([[50, 0]]);
    for (let i = 0; i < 20; i++) run.enemyShots.push(enemyShot(10 + i)); // inside radius 200
    for (let i = 0; i < 10; i++) run.enemyShots.push(enemyShot(500 + i)); // outside
    fillField(run.field, run.enemies, 0, 0);
    launch(run, run.field, [shot({ speed: 0, range: 200, damage: 12, clearMax: 12 })]);
    expect(run.enemyShots.filter(s => s.x < 200)).toHaveLength(8);
    expect(run.enemyShots.filter(s => s.x >= 200)).toHaveLength(10);
    expect(run.enemies.enemies[0]!.hp).toBe(100 - 12);
  });

  it('Covers AE3. level 5 clears up to 40 inside the radius and leaves the outside alone', () => {
    const run = arena([[50, 0]]);
    for (let i = 0; i < 30; i++) run.enemyShots.push(enemyShot(10 + i)); // inside radius 280
    for (let i = 0; i < 10; i++) run.enemyShots.push(enemyShot(500 + i)); // outside
    fillField(run.field, run.enemies, 0, 0);
    launch(run, run.field, [shot({ speed: 0, range: 280, damage: 28, clearMax: 40 })]);
    expect(run.enemyShots.filter(s => s.x < 280)).toHaveLength(0);
    expect(run.enemyShots.filter(s => s.x >= 280)).toHaveLength(10);
    expect(run.enemies.enemies[0]!.hp).toBe(100 - 28);
  });
});
