// Enemy runtime + combat routing integration.
import { describe, expect, it } from 'vitest';
import { allCards, BULLETS, COMBAT_TUNING, ENEMIES, LAYERS, LOOT } from '../../../../src/content';
import { createRun, stepRun } from '../../../../src/game/world/run';
import { createEnemyRuntime, nearestEnemy, cleanupDead, stepSpawn } from '../../../../src/game/enemies/runtime';
import { stepEnemies } from '../../../../src/game';
import { fillField, launch, stepBullets } from '../../../../src/game/combat/bullets';
import { buildCardStates } from '../../../../src/game/cards/runtime';
import type { EnemyDef } from '../../../../src/content';

const projectileCard = allCards().find(c => c.template === 'projectile')!;
const chaser = ENEMIES.find(e => e.id === 'chaser')!;

function makeRun(seed: number, enemies: readonly EnemyDef[] = ENEMIES): ReturnType<typeof createRun> {
  return createRun({
    character: { maxHp: 100, armor: 0, speed: 200, startingWeapon: projectileCard.id } as any,
    layers: LAYERS,
    seed,
    xpCurve: [],
    cards: allCards(),
    enemies, bullets: BULLETS, loot: LOOT, combat: COMBAT_TUNING,
  });
}

describe('enemy runtime', () => {
  it('spawns at edges and moves toward hero (chase AI)', () => {
    const run = makeRun(42, [chaser]);
    stepSpawn(run.enemies, run, [chaser], run.fieldW, run.fieldH, 100);
    expect(run.enemies.enemies.length).toBeGreaterThanOrEqual(1);
    const e = run.enemies.enemies[0]!;
    const beforeX = e.x, beforeY = e.y;
    stepEnemies(run, 0.1);
    const dx = run.player.x - e.x;
    const dy = run.player.y - e.y;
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

  it('flying bullets kill an enemy + cleanupDead records the kill', () => {
    const run = makeRun(1, [chaser]);
    run.enemies.enemies.push({ kind: 'chaser', x: 80, y: 0, hp: 5, radius: 10, speed: 0, damage: 0, armor: 0, flash: 0, windup: 0, chargeTimer: 0 });
    fillField(run.field, run.enemies, 0, 0);
    launch(run, run.field, [{ x: 0, y: 0, dx: 1, dy: 0, speed: 400, range: 300, damage: 8, pierce: 1, homing: false, source: 0 }]);
    for (let i = 0; i < 30; i++) stepBullets(run, run.field, BULLETS, 1 / 60);
    expect(run.enemies.enemies[0]!.hp).toBeLessThanOrEqual(0);
    cleanupDead(run.enemies);
    expect(run.enemies.enemies).toHaveLength(0);
    expect(run.enemies.killsThisStep.length).toBeGreaterThan(0);
  });

  it('area shots damage all enemies within melee radius', () => {
    const run = makeRun(1, [chaser]);
    run.enemies.enemies.push({ kind: 'chaser', x: 10, y: 0, hp: 20, radius: 10, speed: 0, damage: 0, armor: 0, flash: 0, windup: 0, chargeTimer: 0 });
    run.enemies.enemies.push({ kind: 'chaser', x: 20, y: 0, hp: 20, radius: 10, speed: 0, damage: 0, armor: 0, flash: 0, windup: 0, chargeTimer: 0 });
    run.enemies.enemies.push({ kind: 'chaser', x: 100, y: 0, hp: 20, radius: 10, speed: 0, damage: 0, armor: 0, flash: 0, windup: 0, chargeTimer: 0 });
    fillField(run.field, run.enemies, 0, 0);
    launch(run, run.field, [{ x: 0, y: 0, dx: 1, dy: 0, speed: 0, range: 40, damage: 20, pierce: 0, homing: false, source: 0 }]);
    cleanupDead(run.enemies);
    expect(run.enemies.enemies.map(e => e.hp)).toEqual([20]);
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
