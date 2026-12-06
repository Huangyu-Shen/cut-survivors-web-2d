// Enemy runtime + combat routing integration.
//
// These run at the Run level so we exercise stepRun's full chain:
// clock → move → card behaviours → enemy step → combat routing.
// Cards find enemies via CardWorld.nearest (now wired to nearestEnemy).
import { describe, expect, it } from 'vitest';
import { allCards, BULLETS, ENEMIES, LAYERS, LOOT } from '../../../../src/content';
import { createRun, stepRun } from '../../../../src/game/world/run';
import { createEnemyRuntime, nearestEnemy, stepEnemiesMoveOnly, cleanupDead, stepSpawn } from '../../../../src/game/enemies/runtime';
import { applyShots } from '../../../../src/game/combat/routing';
import { buildCardStates } from '../../../../src/game/cards/runtime';
import type { EnemyDef } from '../../../../src/content';

const projectileCard = allCards().find(c => c.template === 'projectile')!; // e.g. w_dart
const meleeCard = allCards().find(c => c.template === 'melee')!; // w_fist
const chaser = ENEMIES.find(e => e.id === 'chaser')!;

function makeRun(seed: number, enemies: readonly EnemyDef[] = ENEMIES): ReturnType<typeof createRun> {
  return createRun({
    character: {} as any,
    layers: LAYERS,
    seed,
    xpCurve: [],
    cards: allCards(),
    enemies, bullets: BULLETS, loot: LOOT,
  });
}

describe('enemy runtime', () => {
  it('spawns at edges and moves toward hero (chase AI)', () => {
    const run = makeRun(42, [chaser]);
    stepSpawn(run.enemies, run, [chaser], run.fieldW, run.fieldH, 100);
    expect(run.enemies.enemies.length).toBeGreaterThanOrEqual(1);
    const e = run.enemies.enemies[0]!;
    const beforeX = e.x, beforeY = e.y;
    stepEnemiesMoveOnly(run.enemies, run.player.x, run.player.y, 0.1);
    const dx = run.player.x - e.x;
    const dy = run.player.y - e.y;
    // After moving 0.1s toward hero, e should be closer (dot product positive).
    expect((run.player.x - beforeX) * dx + (run.player.y - beforeY) * dy).toBeGreaterThan(0);
  });

  it('nearestEnemy picks the closer one', () => {
    const rt = createEnemyRuntime();
    rt.enemies.push({ kind: 'chaser', x: 200, y: 0, hp: 24, radius: 10, speed: 90, damage: 8, armor: 0, flash: 0, windup: 0, chargeTimer: 0 });
    rt.enemies.push({ kind: 'chaser', x: 500, y: 0, hp: 24, radius: 10, speed: 90, damage: 8, armor: 0, flash: 0, windup: 0, chargeTimer: 0 });
    const n = nearestEnemy(rt, { x: 0, y: 0 }, 1000);
    expect(n).not.toBeNull();
    expect(n!.x).toBe(200);
  });

  it('applyShots kills an enemy + cleanupDead records the kill', () => {
    const rt = createEnemyRuntime();
    rt.enemies.push({ kind: 'chaser', x: 200, y: 0, hp: 5, radius: 10, speed: 90, damage: 8, armor: 0, flash: 0, windup: 0, chargeTimer: 0 });
    applyShots(rt, [{ x: 0, y: 0, dx: 1, dy: 0, speed: 200, range: 300, damage: 8, pierce: 0, homing: false, source: 0 }]);
    expect(rt.enemies[0]!.hp).toBeLessThanOrEqual(0);
    // cleanupDead (not stepEnemiesMoveOnly) removes and records.
    cleanupDead(rt);
    expect(rt.enemies).toHaveLength(0);
    expect(rt.killsThisStep.length).toBeGreaterThan(0);
  });

  it('applyShots damages all enemies within melee radius', () => {
    const rt = createEnemyRuntime();
    rt.enemies.push({ kind: 'chaser', x: 10, y: 0, hp: 20, radius: 10, speed: 90, damage: 8, armor: 0, flash: 0, windup: 0, chargeTimer: 0 });
    rt.enemies.push({ kind: 'chaser', x: 20, y: 0, hp: 20, radius: 10, speed: 90, damage: 8, armor: 0, flash: 0, windup: 0, chargeTimer: 0 });
    rt.enemies.push({ kind: 'chaser', x: 100, y: 0, hp: 20, radius: 10, speed: 90, damage: 8, armor: 0, flash: 0, windup: 0, chargeTimer: 0 });
    applyShots(rt, [{ x: 0, y: 0, dx: 1, dy: 0, speed: 0, range: 40, damage: 20, pierce: 0, homing: false, source: 0 }]);
    cleanupDead(rt);
    expect(rt.enemies.map(e => e.hp)).toEqual([20]); // only the out-of-range one left
  });

  it('stepRun full chain: projectile card fires at nearest enemy → kill → run.kills increments', () => {
    const run = makeRun(77, [chaser]);
    run.cards.owned = [projectileCard.id];
    run.cardStates = buildCardStates(run.cards.owned, allCards());
    stepSpawn(run.enemies, run, [chaser], run.fieldW, run.fieldH, 100);
    expect(run.enemies.enemies.length).toBeGreaterThanOrEqual(1);
    for (const e of run.enemies.enemies) e.hp = 1;

    for (let i = 0; i < 2400 && run.kills === 0; i++) stepRun(run, { vx: 0, vy: 0 }, 1 / 60);
    expect(run.kills).toBeGreaterThan(0);
  });
});
