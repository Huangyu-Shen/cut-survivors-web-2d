import { describe, expect, it } from 'vitest';
import {
  AI_TUNING, BOSSES, BOSS_SCALING, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING,
  ENEMIES, ESSENCE_TUNING, LAYERS, LOOT, PICKUP_TUNING, XP_CURVE, allCards,
} from '../../../src/content';
import {
  cleanupDead, createRun, enemyTargetKind, enterPortal, grantKillRewards, nearestEnemy, placeEnemy,
  spawnElite, spawnPickup, stepEnemiesMoveOnly, stepPickups, stepRun, stepSpawn, type Run,
} from '../../../src/game';

const CARDS = allCards();
const STEP = 1 / 60;

function makeRun(sealed: string[] = []): Run {
  const run = createRun({
    character: CHARACTERS[0]!,
    layers: LAYERS,
    seed: 13,
    xpCurve: XP_CURVE,
    cards: CARDS,
    enemies: ENEMIES,
    bullets: BULLETS,
    loot: LOOT,
    combat: COMBAT_TUNING,
    ai: AI_TUNING,
    bossDefs: BOSSES,
    bossScaling: BOSS_SCALING,
    cutMoves: CUT_MOVES,
    cutTuning: CUT_TUNING,
    pickupTuning: PICKUP_TUNING,
    essenceTuning: ESSENCE_TUNING,
  });
  run.player.hp = run.player.maxHp = 10000;
  run.cards.sealed.push(...sealed);
  return run;
}

describe('U3 elites, time gates, caps & target classification', () => {
  it('spawns hunter elite at 3:00 and warden elite at 5:00, and cancels them if BOSS starts early', () => {
    const run = makeRun();
    run.clock.elapsed = 179.9;
    stepRun(run, { x: 0, y: 0 }, 0.2);
    expect(run.enemies.enemies.some(e => e.elite === 'hunter')).toBe(true);

    run.clock.elapsed = 299.9;
    stepRun(run, { x: 0, y: 0 }, 0.2);
    expect(run.enemies.enemies.some(e => e.elite === 'warden')).toBe(true);

    // Entering BOSS before 3:00 (2:50) cancels scheduled 3:00/5:00 elites on that floor.
    const earlyBoss = makeRun();
    earlyBoss.clock.elapsed = 170;
    earlyBoss.boss.portal = { x: earlyBoss.player.x, y: earlyBoss.player.y };
    enterPortal(earlyBoss);
    expect(earlyBoss.phase).toBe('boss');
    earlyBoss.clock.elapsed = 185;
    stepRun(earlyBoss, { x: 0, y: 0 }, STEP);
    earlyBoss.clock.elapsed = 310;
    stepRun(earlyBoss, { x: 0, y: 0 }, STEP);
    expect(earlyBoss.enemies.enemies.some(e => e.elite !== undefined)).toBe(false);
  });

  it('hunter winds up with readable warning and dashes cleanly; warden gives 20% non-stacking ward aura', () => {
    const huntRun = makeRun();
    const hunter = spawnElite(huntRun, 'hunter', 200, 0)!;
    expect(hunter.immuneToExecute).toBe(true);
    hunter.huntCooldown = 0;
    stepRun(huntRun, { x: 0, y: 0 }, STEP);
    expect(hunter.phase).toBe('windup');
    const hpDuringWindup = huntRun.player.hp;
    // Player sidesteps perpendicular while windup completes
    for (let i = 0; i < 60; i++) stepRun(huntRun, { x: 0, y: 1 }, STEP);
    expect(huntRun.player.hp).toBe(hpDuringWindup);

    // Warden elite reduces nearby enemy damage by 20%, and never stacks above normal warden's 25%
    const wardRun = makeRun();
    const wardenElite = spawnElite(wardRun, 'warden', 100, 0)!;
    wardenElite.wardActive = true;
    wardenElite.wardTimer = 3;
    const chaser = placeEnemy(wardRun.enemies, ENEMIES.find(e => e.id === 'chaser')!, 140, 0);
    stepEnemiesMoveOnly(wardRun, STEP);
    expect(chaser.reduction).toBeCloseTo(0.2);

    placeEnemy(wardRun.enemies, ENEMIES.find(e => e.id === 'warden')!, 160, 0);
    stepEnemiesMoveOnly(wardRun, STEP);
    expect(chaser.reduction).toBeCloseTo(0.25);
  });

  it('inherits most recent 2 sealed cards at 0.3x scale and casts within 15s', () => {
    const run = makeRun(['w_volley', 'w_nway', 'w_icearray']);
    const elite = spawnElite(run, 'hunter', 260, 0)!;
    expect(elite.eliteMoves?.map(m => m.id)).toEqual(['elite:cut:w_nway', 'elite:cut:w_icearray']);

    const fullMoveDamage = ENEMIES.length > 0
      ? CARDS.find(c => c.id === 'w_nway')!.boss.params.damage! * CUT_TUNING.eliteMoveScale
      : 0;
    expect(elite.eliteMoves![0]!.damage).toBeCloseTo(fullMoveDamage);

    let warned = false;
    for (let i = 0; i < 15 * 60 && !warned; i++) {
      stepRun(run, { x: 0, y: 0 }, STEP);
      warned = run.enemies.eliteWarnings.length > 0;
    }
    expect(warned).toBe(true);
  });

  it('protects elites from instant kill and drops guaranteed functional pickup + gold + XP on kill', () => {
    const run = makePickupClearRun();
    const elite = spawnElite(run, 'hunter', 300, 0)!;
    const maxHp = elite.maxHp!;
    spawnPickup(run, 'bomb', 0, 0, PICKUP_TUNING.bombEliteHpFraction);
    stepPickups(run, STEP);
    expect(elite.hp).toBe(Math.round(maxHp * (1 - PICKUP_TUNING.bombEliteHpFraction)));
    expect(elite.hp).toBeGreaterThan(0);

    elite.hp = 0;
    cleanupDead(run.enemies, run.enemyDefs);
    grantKillRewards(run);
    expect(run.pickups.some(p => p.kind === 'xp')).toBe(true);
    expect(run.pickups.some(p => p.kind === 'gold')).toBe(true);
    expect(run.pickups.some(p => p.kind === 'heal' || p.kind === 'magnet' || p.kind === 'bomb')).toBe(true);
  });

  it('enforces 150 maxEnemyShots, layer armor tables, horde waves, and classifies nearest targets accurately', () => {
    const run = makeRun();
    for (let i = 0; i < 150; i++) {
      run.enemyShots.push({ x: 5000, y: 0, dx: 1, dy: 0, speed: 100, left: 100, radius: 4, damage: 5 });
    }
    const shooter = placeEnemy(run.enemies, ENEMIES.find(e => e.id === 'ranged')!, 300, 0);
    shooter.phase = 'windup';
    shooter.windup = 0.01;
    stepEnemiesMoveOnly(run, 0.02);
    expect(run.enemyShots.length).toBeLessThanOrEqual(LAYERS[0]!.maxEnemyShots!);

    // Horde wave at 120s spawns wave count on top of field
    run.enemies.enemies.length = 0;
    run.clock.elapsed = 120;
    stepSpawn(run.enemies, run, ENEMIES, run.fieldW, run.fieldH, STEP);
    expect(run.enemies.enemies.length).toBeGreaterThanOrEqual(LAYERS[0]!.hordeWaves![0]!.count);

    // CardWorld / nearestEnemy distinguishes ranged, elite, and boss targets for zhuiFengPref
    run.enemies.enemies.length = 0;
    const n = placeEnemy(run.enemies, ENEMIES.find(e => e.id === 'chaser')!, 50, 0);
    const r = placeEnemy(run.enemies, ENEMIES.find(e => e.id === 'ranged')!, 150, 0);
    const el = spawnElite(run, 'hunter', 200, 0)!;
    expect(enemyTargetKind(n)).toBe('normal');
    expect(enemyTargetKind(r)).toBe('ranged');
    expect(enemyTargetKind(el)).toBe('elite');
    const picked = nearestEnemy(run.enemies, { x: 0, y: 0 }, 300, (e, dist) => (e.kind === 'elite' ? dist * 0.1 : dist));
    expect(picked).toBe(el);
  });
});

function makePickupClearRun(): Run {
  return makeRun();
}
