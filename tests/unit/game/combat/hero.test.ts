// Hero damage pipeline + loot from kills.
import { describe, expect, it } from 'vitest';
import { allCards, BULLETS, COMBAT_TUNING, ENEMIES, LAYERS, LOOT, PICKUP_TUNING } from '../../../../src/content';
import { createRun, stepRun } from '../../../../src/game/world/run';
import { stepSpawn } from '../../../../src/game/enemies/runtime';
import { enemyContactDamage, grantKillRewards, hurtHero, isInvulnerable } from '../../../../src/game/combat/hero';
import { stepPickups } from '../../../../src/game/loot/pickups';
import type { EnemyDef } from '../../../../src/content';

const chaser = ENEMIES.find(e => e.id === 'chaser')!;

function makeRunWithXpCurve(seed = 1, enemies: readonly EnemyDef[] = ENEMIES): ReturnType<typeof createRun> {
  return createRun({
    character: {
      maxHp: 100, armor: 0, speed: 200,
      startingWeapon: 'w_dart',
    } as any,
    layers: LAYERS,
    seed,
    xpCurve: [[2, 15], [3, 35], [4, 70]] as const,
    cards: allCards(),
    enemies, bullets: BULLETS, loot: LOOT, combat: COMBAT_TUNING, pickupTuning: PICKUP_TUNING,
  });
}

describe('hero damage pipeline', () => {
  it('hurtHero applies armor reduction and triggers invuln', () => {
    const run = makeRunWithXpCurve();
    run.player.armor = 3;
    hurtHero(run.player, 10, COMBAT_TUNING.invulnSeconds);
    // armor 3 → dealt = max(1, 10 - 3) = 7.
    expect(run.player.maxHp - run.player.hp).toBe(7);
    expect(isInvulnerable(run.player)).toBe(true);
  });

  it('hurtHero shield absorbs first, armor second', () => {
    const run = makeRunWithXpCurve();
    run.player.armor = 0;
    run.player.shield = 5;
    hurtHero(run.player, 8, COMBAT_TUNING.invulnSeconds);
    // shield 5 absorbs 5, remaining 3 goes to hp (armor 0 → 3 hp damage).
    expect(run.player.shield).toBe(0);
    expect(run.player.maxHp - run.player.hp).toBe(3);
  });

  it('hurtHero returns 0 while invulnerable', () => {
    const run = makeRunWithXpCurve();
    hurtHero(run.player, 50, COMBAT_TUNING.invulnSeconds); // first hit
    expect(isInvulnerable(run.player)).toBe(true);
    const hpAfterFirst = run.player.hp;
    hurtHero(run.player, 50, COMBAT_TUNING.invulnSeconds); // second hit — invuln
    expect(run.player.hp).toBe(hpAfterFirst); // unchanged
  });

  it('enemyContactDamage hits hero when enemy is in range', () => {
    const run = makeRunWithXpCurve(42, [chaser]);
    run.enemies.enemies.length = 0;
    run.enemies.enemies.push({
      kind: 'chaser', x: 5, y: 0,
      hp: 24, radius: chaser.radius, speed: 90, damage: chaser.damage,
      armor: chaser.armor ?? 0, flash: 0, windup: 0, chargeTimer: 0,
    });
    const heroHpBefore = run.player.hp;
    enemyContactDamage(run);
    expect(run.player.hp).toBeLessThan(heroHpBefore);
  });

  it('enemyContactDamage does nothing while invulnerable', () => {
    const run = makeRunWithXpCurve(42, [chaser]);
    run.enemies.enemies.length = 0;
    stepSpawn(run.enemies, run, [chaser], run.fieldW, run.fieldH, 100);
    hurtHero(run.player, 10, COMBAT_TUNING.invulnSeconds); // trigger invuln
    const heroHp = run.player.hp;
    enemyContactDamage(run);
    expect(run.player.hp).toBe(heroHp);
  });

  it('grantKillRewards drops gold + xp pickups collected via stepPickups', () => {
    const run = makeRunWithXpCurve();
    run.enemies.killsThisStep = [
      { kind: 'chaser', x: 0, y: 0 },
      { kind: 'chaser', x: 0, y: 0 },
    ];
    const goldBefore = run.gold;
    const xpBefore = run.xp;
    grantKillRewards(run);
    expect(run.pickups.length).toBeGreaterThan(0);
    stepPickups(run, 1 / 60);
    expect(run.xp).toBeGreaterThan(xpBefore);
    expect(run.gold).toBeGreaterThanOrEqual(goldBefore);
  });

  it('stepRun full chain: enemy damage → hero hp → game over → phase=settlement', () => {
    const run = makeRunWithXpCurve(99, [chaser]);
    run.player.hp = 1; // one-hit
    run.enemies.enemies.length = 0;
    stepSpawn(run.enemies, run, [chaser], run.fieldW, run.fieldH, 100);

    for (let i = 0; i < 900 && run.phase !== 'settlement'; i++) {
      stepRun(run, { vx: 0, vy: 0 }, 1 / 60);
    }
    expect(run.phase).toBe('settlement');
    expect(run.player.hp).toBeLessThanOrEqual(0);
  });
});
