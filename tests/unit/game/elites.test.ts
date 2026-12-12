import { describe, expect, it } from 'vitest';
import {
  AI_TUNING, BOSSES, BOSS_SCALING, DIFFICULTY, BOSS_SUMMON_TUNING, BULLETS, CHARACTERS, COMBAT_TUNING,
  CUT_MOVES, CUT_TUNING, DEBUFF_TUNING, ENEMIES, FIELD_TUNING, LAYERS, LOOT,
  PICKUP_TUNING, SUMMON_TUNING, TRIGGER_TUNING, XP_CURVE, ZONE_TUNING, 
} from '../../../src/content';
import {
  cleanupDead, createRun, enemyTargetKind, enterPortal, grantKillRewards, nearestEnemy,
  placeEnemy, spawnElite, spawnPickup, stepEnemiesMoveOnly, stepPickups, stepRun, stepSpawn, type Run,
} from '../../../src/game';
import { existingHazards, hasSafeSpot } from '../../../src/game/boss/safety';
import { buildCardStates } from '../../../src/game/cards';
import { legacyCards, teachBoss } from '../../fixtures/legacy-cards';

const CARDS = legacyCards();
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
    // This suite is about the cut previews; the elites' own attack is covered in elite-attack.test.ts.
    bossDefs: BOSSES.map(def => ({ ...def, eliteMove: undefined as never })),
    bossScaling: BOSS_SCALING, difficulty: DIFFICULTY,
    cutMoves: CUT_MOVES,
    cutTuning: CUT_TUNING,
    pickupTuning: PICKUP_TUNING,
    fieldTuning: FIELD_TUNING,
    summonTuning: SUMMON_TUNING,
    zoneTuning: ZONE_TUNING,
    debuffTuning: DEBUFF_TUNING,
    triggerTuning: TRIGGER_TUNING,
    bossSummonTuning: BOSS_SUMMON_TUNING,
  });
  run.player.hp = run.player.maxHp = 10000;
  run.cards.sealed.push(...sealed);
  teachBoss(run, sealed);
  return run;
}

function stepUntil(run: Run, done: () => boolean, seconds: number, move = { x: 0, y: 0 }): boolean {
  const steps = Math.ceil(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    if (done()) return true;
    stepRun(run, move, STEP);
  }
  return done();
}

function bossDamageScale(run: Run): number {
  // What the table says, not what the code under test returns.
  return DIFFICULTY.baseLayers[run.layerIndex]!.damage * (1 + run.difficulty.level * DIFFICULTY.adaptive.scaleWeights.damage);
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

    const fullMoveDamage = CARDS.find(c => c.id === 'w_nway')!.boss.params.damage! * CUT_TUNING.eliteMoveScale;
    expect(elite.eliteMoves![0]!.damage).toBeCloseTo(fullMoveDamage);

    let warned = false;
    for (let i = 0; i < 15 * 60 && !warned; i++) {
      stepRun(run, { x: 0, y: 0 }, STEP);
      warned = run.enemies.eliteWarnings.length > 0;
    }
    expect(warned).toBe(true);
    expect(run.enemies.eliteWarnings[0]!.castId).toBe(`elite:${elite.casterId}:cut:w_nway`);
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

describe('U11 elite 0.3x shared preview, guards and cleanup', () => {
  it('warden casts without waiting for its ward', () => {
    const run = makeRun(['w_nway']);
    const warden = spawnElite(run, 'warden', 200, 0)!;
    warden.cutWait = 0;
    expect(stepUntil(run, () => run.enemies.eliteWarnings.length > 0, 1)).toBe(true);
    expect(warden.wardActive).toBe(false);
  });

  it('summons exactly one attachment at 0.3x the BOSS HP and damage', () => {
    const run = makeRun(['w_drone']);
    const elite = spawnElite(run, 'hunter', 200, 0)!;
    elite.cutWait = 0;
    expect(stepUntil(run, () => run.enemies.eliteWarnings.length > 0, 5)).toBe(true);

    const warning = run.enemies.eliteWarnings[0]!;
    expect(warning.move.cast.action.kind).toBe('summon');
    expect(stepUntil(run, () => run.summons.some(s => s.casterId === elite.casterId), 3)).toBe(true);

    const summons = run.summons.filter(s => s.casterId === elite.casterId);
    expect(summons).toHaveLength(1);
    expect(summons[0]!.hp).toBeCloseTo(15 * CUT_TUNING.eliteMoveScale * BOSS_SUMMON_TUNING.hpByLayer[0]!);
    expect(summons[0]!.damage).toBeCloseTo(10 * CUT_TUNING.eliteMoveScale * bossDamageScale(run));
  });

  it('caps elite dash distance at 180 without any absolute world clamp', () => {
    const run = makeRun(['s_bull']);
    run.player.x = 4000;
    run.player.y = 0;
    const elite = spawnElite(run, 'hunter', 2000, 0)!;
    elite.cutWait = 0;

    expect(stepUntil(run, () => run.enemies.eliteWarnings.length > 0, 5)).toBe(true);
    const action = run.enemies.eliteWarnings[0]!.move.cast.action;
    expect(action.kind).toBe('dash');
    if (action.kind !== 'dash') return;
    expect(action.distance).toBeCloseTo(Math.min(500 * CUT_TUNING.eliteMoveScale, CUT_TUNING.eliteDashDistance));

    const startX = elite.x;
    expect(stepUntil(run, () => (run.boss.dashes ?? []).some(d => d.casterId === elite.casterId), 2)).toBe(true);
    const moved = stepUntil(run, () => Math.abs(elite.x - startX) > 0, 1);
    expect(moved).toBe(true);
    expect(Math.abs(elite.x - startX)).toBeLessThanOrEqual(CUT_TUNING.eliteDashDistance + 1e-6);
    expect(elite.x).toBeGreaterThan(1600);
  });

  it.each([
    ['w_lightbeam', 'projectile'],
    ['s_bull', 'dash'],
    ['w_icearray', 'aoe'],
    ['s_wall', 'zone'],
    ['p_slowaura', 'debuff'],
    ['p_chest', 'trigger'],
    ['w_drone', 'summon'],
  ])('runs %s as a real 0.3x %s preview', (cardId, prototype) => {
    const run = makeRun([cardId]);
    const elite = spawnElite(run, 'hunter', 200, 0)!;
    elite.cutWait = 0;
    const hpBefore = run.player.hp;

    expect(stepUntil(run, () => run.enemies.eliteWarnings.length > 0, 6)).toBe(true);
    const warning = run.enemies.eliteWarnings[0]!;
    expect(warning.move.cast.cardId).toBe(cardId);

    switch (prototype) {
      case 'projectile': {
        expect(stepUntil(run, () => run.enemyShots.some(s => s.fromCut && s.casterId === elite.casterId), 2)).toBe(true);
        const shot = run.enemyShots.find(s => s.fromCut && s.casterId === elite.casterId)!;
        expect(shot.damage).toBeCloseTo(26 * CUT_TUNING.eliteMoveScale * bossDamageScale(run));
        break;
      }
      case 'dash': {
        expect(stepUntil(run, () => (run.boss.dashes ?? []).length > 0, 2)).toBe(true);
        expect(run.boss.dashes![0]!.damage).toBeCloseTo(20 * CUT_TUNING.eliteMoveScale * bossDamageScale(run));
        break;
      }
      case 'aoe': {
        expect(stepUntil(run, () => run.player.hp < hpBefore, 2)).toBe(true);
        break;
      }
      case 'zone': {
        expect(stepUntil(run, () => run.zones.some(z => z.casterId === elite.casterId), 3)).toBe(true);
        const zone = run.zones.find(z => z.casterId === elite.casterId)!;
        expect(zone.radius).toBeCloseTo(180 * CUT_TUNING.eliteMoveScale);
        expect(zone.damage).toBeCloseTo(5 * CUT_TUNING.eliteMoveScale * bossDamageScale(run));
        break;
      }
      case 'debuff': {
        expect(stepUntil(run, () => (run.debuffs ?? []).length > 0, 2)).toBe(true);
        const slow = run.debuffs!.find(d => d.kind === 'slow')!;
        expect(slow.amount).toBeCloseTo(0.25 * CUT_TUNING.eliteMoveScale);
        break;
      }
      case 'trigger': {
        expect(stepUntil(run, () => (run.boss.windows ?? []).some(w => w.casterId === elite.casterId), 2)).toBe(true);
        const window = run.boss.windows!.find(w => w.casterId === elite.casterId)!;
        expect(window.cardId).toBe('p_chest');
        expect(window.bountyGold).toBe(0);
        expect(window.chestRadius).toBeCloseTo(40 * CUT_TUNING.eliteMoveScale);
        const gold = run.gold;
        run.player.x = window.chestX;
        run.player.y = window.chestY;
        stepRun(run, { x: 0, y: 0 }, STEP);
        expect(run.gold).toBe(gold);
        break;
      }
      case 'summon': {
        expect(stepUntil(run, () => run.summons.some(s => s.casterId === elite.casterId), 2)).toBe(true);
        const summons = run.summons.filter(s => s.casterId === elite.casterId);
        expect(summons).toHaveLength(1);
        expect(summons[0]!.hp).toBeCloseTo(15 * CUT_TUNING.eliteMoveScale * BOSS_SUMMON_TUNING.hpByLayer[0]!);
        break;
      }
    }
  });

  it('defers a cut when no safe spot remains and only starts once the hero can escape', () => {
    const run = makeRun(['w_lightbeam']);
    const elite = spawnElite(run, 'hunter', 200, 0)!;
    elite.cutWait = 0;
    const normalSpeed = run.player.speed;
    run.player.speed = 0;

    for (let i = 0; i < 120; i++) {
      stepRun(run, { x: 0, y: 0 }, STEP);
      expect(run.enemies.eliteWarnings.length).toBe(0);
    }

    run.player.speed = normalSpeed;
    expect(stepUntil(run, () => run.enemies.eliteWarnings.length > 0, 3)).toBe(true);
    const warning = run.enemies.eliteWarnings[0]!;
    expect(hasSafeSpot(run, existingHazards(run), warning.hazards, warning.move.warning, CUT_MOVES.caps.safeSamples)).toBe(true);
  });

  it('counts hunter corridors and live BOSS actions, never the harmless warden ward circle', () => {
    const run = makeRun();
    const warden = spawnElite(run, 'warden', 300, 0)!;
    warden.wardActive = true;
    expect(existingHazards(run).some(h => h.shape === 'circle' && h.cx === warden.x && h.cy === warden.y)).toBe(false);

    const hunter = spawnElite(run, 'hunter', 500, 0)!;
    hunter.phase = 'windup';
    hunter.dirX = 1;
    hunter.dirY = 0;
    expect(existingHazards(run).some(h => h.shape === 'line' && h.x1 === hunter.x && h.x2 > hunter.x)).toBe(true);

    hunter.phase = 'idle';
    run.boss.actives = [{
      kind: 'expandingRing', castId: 'own:test', casterId: 99, moveId: 'sword-ring',
      origin: { x: 0, y: 0 }, target: { x: 0, y: 0 }, hazards: [], damage: 1, heroRadius: 0,
      cx: 0, cy: 0, inner: 100, outer: 400, band: 20, expand: 1, gaps: 2, gapWidth: 0.4,
      gapOffset: 0, elapsed: 0, hit: false,
    }];
    expect(existingHazards(run).some(h => h.shape === 'ring' && h.outerRadius >= 400)).toBe(true);
  });

  it('purges an elite caster in the same step, pays no bounty and leaves the BOSS intact', () => {
    const run = makeRun(['s_wall']);
    run.boss.portal = { x: run.player.x, y: run.player.y };
    enterPortal(run);
    const boss = run.enemies.enemies.find(e => e.boss)!;
    const cutMoves = run.boss.tracks.cut.moves.length;
    const cutTotal = run.boss.cutBountyTotal ?? 0;

    const elite = spawnElite(run, 'hunter', 600, 0)!;
    run.zones.push({
      id: 1, cardId: 's_wall', source: 0, x: 600, y: 0, radius: 40, damage: 1,
      tickInterval: 0.5, tickLeft: 0.5, timeLeft: 3, fromEnemy: true,
      castId: 'cut:s_wall', casterId: elite.casterId!,
    });
    run.enemyShots.push({
      x: 600, y: 0, dx: 1, dy: 0, speed: 100, left: 1, radius: 4, damage: 1,
      castId: 'cut:s_wall', casterId: elite.casterId!, fromCut: true,
    });
    const gold = run.gold;

    elite.hp = 0;
    stepRun(run, { x: 0, y: 0 }, STEP);

    expect(run.enemies.enemies.includes(elite)).toBe(false);
    expect(run.enemies.eliteWarnings.some(w => w.casterId === elite.casterId)).toBe(false);
    expect(run.zones.some(z => z.casterId === elite.casterId)).toBe(false);
    expect(run.enemyShots.some(s => s.casterId === elite.casterId)).toBe(false);
    expect(run.gold).toBe(gold);
    expect(run.enemies.enemies.find(e => e.boss)).toBe(boss);
    expect(run.boss.tracks.cut.moves.length).toBe(cutMoves);
    expect(run.boss.cutBountyTotal ?? 0).toBe(cutTotal);
  });

  it('never starts an elite cut once the BOSS fight has begun', () => {
    const run = makeRun(['w_nway', 's_wall']);
    run.boss.portal = { x: run.player.x, y: run.player.y };
    enterPortal(run);
    const elite = spawnElite(run, 'warden', 300, 0)!;
    elite.wardActive = true;
    elite.wardTimer = 10;

    for (let i = 0; i < 600; i++) {
      stepRun(run, { x: 0, y: 0 }, STEP);
      expect(run.enemies.eliteWarnings.length).toBe(0);
    }
  });

  it('scales a 12-level-above-reference elite to 1.84x HP', () => {
    const run = makeRun();
    run.level = 22;
    const elite = spawnElite(run, 'hunter', 300, 0)!;
    const def = ENEMIES.find(e => e.eliteKind === 'hunter')!;
    expect(elite.maxHp).toBe(Math.round(def.hpByLayer![0]! * 1.84));
  });
});

function makePickupClearRun(): Run {
  return makeRun();
}

describe('U11 review round 1: frozen dash, exclusivity, guard fairness, caps and the door', () => {
  /** Steps with only the elites and their attachment bodies, so crowd contact never colours an assertion. */
  function stepElite(run: Run): void {
    run.enemies.enemies = run.enemies.enemies.filter(e => e.elite !== undefined || e.boss === true || e.proxyOf !== undefined);
    stepRun(run, { x: 0, y: 0 }, STEP);
  }

  function spawnCutElite(run: Run, kind: 'hunter' | 'warden', x = 2000, y = 0) {
    const elite = spawnElite(run, kind, x, y)!;
    elite.cutWait = 0;
    elite.huntCooldown = 1e9;
    elite.hp = elite.maxHp = 1e9;
    return elite;
  }

  it('keeps the charge origin frozen and damages only inside the drawn body-width corridor', () => {
    for (const inside of [false, true]) {
      const run = makeRun(['s_bull']);
      const elite = spawnCutElite(run, 'hunter');
      let warned = false;
      for (let i = 0; i < 6 * 60 && !warned; i++) {
        stepElite(run);
        warned = run.enemies.eliteWarnings.length > 0;
      }
      expect(warned).toBe(true);
      const warning = run.enemies.eliteWarnings[0]!;
      // Judge the corridor after it has stopped following the hero.
      while (warning.move.warning - warning.t > 0.3) stepElite(run);
      const line = warning.hazards[0]!;
      if (line.shape !== 'line') throw new Error('elite dash must warn a corridor');
      const halfWidth = Math.max(CUT_MOVES.dashHalfWidth * CUT_TUNING.eliteMoveScale, elite.radius);
      expect(line.halfWidth).toBeCloseTo(halfWidth);

      // Stand halfway along the frozen corridor, 1px inside or outside its drawn edge.
      const len = Math.hypot(warning.targetX - warning.originX, warning.targetY - warning.originY) || 1;
      const ux = (warning.targetX - warning.originX) / len, uy = (warning.targetY - warning.originY) / len;
      const heroR = run.combat!.heroRadius;
      const offset = halfWidth + heroR + (inside ? -1 : 1);
      run.player.x = warning.originX + ux * 75 - uy * offset;
      run.player.y = warning.originY + uy * 75 + ux * offset;

      let dash = (run.boss.dashes ?? [])[0];
      for (let i = 0; i < 240 && !dash; i++) {
        stepElite(run);
        dash = (run.boss.dashes ?? [])[0];
      }
      expect(dash).toBeDefined();
      // The caster never drifted during the warning: the real start is the drawn origin.
      expect(dash!.startX).toBeCloseTo(warning.originX);
      expect(dash!.startY).toBeCloseTo(warning.originY);
      expect(elite.x).toBeCloseTo(warning.originX);
      expect(elite.y).toBeCloseTo(warning.originY);

      const hpBefore = run.player.hp;
      for (let i = 0; i < 240 && (run.boss.dashes ?? []).length > 0; i++) stepElite(run);
      if (inside) {
        expect(run.player.hp).toBeLessThan(hpBefore);
        expect(run.telemetry.lastHitSource?.kind).toBe('boss_dash');
      } else {
        expect(run.player.hp).toBe(hpBefore);
      }
    }
  });

  it('keeps a warned and charging elite on its corridor through hero push and pull', () => {
    const run = makeRun(['s_bull']);
    run.cards.owned.push('w_pillar', 'w_singularity');
    run.cardStates = buildCardStates(run.cards.owned, CARDS);
    const live = run.cardStates.filter(s => s.card.id === 'w_pillar' || s.card.id === 'w_singularity');
    expect(live).toHaveLength(2);
    for (const s of live) s.wait = 1e9;

    const elite = spawnCutElite(run, 'hunter', 60);
    let warning = run.enemies.eliteWarnings[0];
    for (let i = 0; i < 2 * 60 && !warning; i++) {
      stepRun(run, { x: 0, y: 0 }, STEP);
      warning = run.enemies.eliteWarnings[0];
    }
    expect(warning).toBeDefined();
    const origin = { x: warning!.originX, y: warning!.originY };
    const line = warning!.hazards[0]!;
    if (line.shape !== 'line') throw new Error('elite dash must warn a corridor');

    // Stand 1px outside the drawn edge, halfway down the corridor, still inside both area radii.
    const len = Math.hypot(warning!.targetX - origin.x, warning!.targetY - origin.y) || 1;
    const ux = (warning!.targetX - origin.x) / len, uy = (warning!.targetY - origin.y) / len;
    const offset = Math.max(line.halfWidth, elite.radius) + run.combat!.heroRadius + 1;
    run.player.x = origin.x + ux * 75 - uy * offset;
    run.player.y = origin.y + uy * 75 + ux * offset;

    // Release both push/pull cards while the warning still locks the body.
    for (const s of live) s.wait = 0;
    stepRun(run, { x: 0, y: 0 }, STEP);
    expect(live.every(s => s.wait > 0), 'both push and pull cards must have fired').toBe(true);
    expect(elite.x).toBeCloseTo(origin.x);
    expect(elite.y).toBeCloseTo(origin.y);
    for (let i = 0; i < 120 && run.enemies.eliteWarnings.length > 0; i++) {
      stepRun(run, { x: 0, y: 0 }, STEP);
      expect(elite.x).toBeCloseTo(origin.x);
      expect(elite.y).toBeCloseTo(origin.y);
    }

    const dash = (run.boss.dashes ?? []).find(d => d.casterId === elite.casterId);
    expect(dash).toBeDefined();
    expect(dash!.startX).toBeCloseTo(origin.x);
    expect(dash!.startY).toBeCloseTo(origin.y);

    // Fire both again during the charge itself: the body must still only travel its corridor.
    for (const s of live) s.wait = 0;
    const hp = run.player.hp;
    for (let i = 0; i < 120 && (run.boss.dashes ?? []).some(d => d.casterId === elite.casterId); i++) {
      stepRun(run, { x: 0, y: 0 }, STEP);
    }
    const dx = elite.x - dash!.startX, dy = elite.y - dash!.startY;
    const along = dx * dash!.dirX + dy * dash!.dirY;
    const cross = Math.abs(dy * dash!.dirX - dx * dash!.dirY);
    expect(cross).toBeLessThan(1e-6);
    expect(along).toBeCloseTo(dash!.distance, 3);
    // The hero stands 1px outside the drawn edge for the whole charge: no damage.
    expect(run.player.hp).toBe(hp);
  });

  it('never overlaps the hunter hunt cycle with its cut charge and never out-runs the dash', () => {
    const run = makeRun(['s_bull']);
    const elite = spawnCutElite(run, 'hunter', 200);
    let warned = false;
    for (let i = 0; i < 6 * 60 && !warned; i++) {
      stepElite(run);
      warned = run.enemies.eliteWarnings.length > 0;
    }
    expect(warned).toBe(true);
    const action = run.enemies.eliteWarnings[0]!.move.cast.action;
    if (action.kind !== 'dash') throw new Error('s_bull must compile to a dash');
    // The hunt cycle becomes ready while the cut charge is still running.
    elite.huntCooldown = 0;

    let prev = { x: elite.x, y: elite.y };
    let sawDash = false, maxStep = 0;
    for (let i = 0; i < 600; i++) {
      stepElite(run);
      const cutPending = run.enemies.eliteWarnings.some(w => w.owner === elite && w.move.cast.action.kind === 'dash');
      const cutDash = (run.boss.dashes ?? []).some(d => d.casterId === elite.casterId);
      const hunting = elite.phase === 'windup' || elite.phase === 'dash';
      expect(cutPending && hunting).toBe(false);
      expect(cutDash && hunting).toBe(false);
      const moved = Math.hypot(elite.x - prev.x, elite.y - prev.y);
      if (cutPending) expect(moved).toBe(0);
      if (cutDash) { sawDash = true; maxStep = Math.max(maxStep, moved); }
      prev = { x: elite.x, y: elite.y };
      if (sawDash && !cutDash && !cutPending) break;
    }
    expect(sawDash).toBe(true);
    expect(maxStep).toBeLessThanOrEqual(action.speed * STEP + 1e-6);
    // The state machine resumes once the cut charge is completely over.
    elite.huntCooldown = 0;
    stepElite(run);
    expect(elite.phase).toBe('windup');
  });

  it('lets every one of the 87 cards start beside an active warden guard', () => {
    for (const card of CARDS) {
      const run = makeRun([card.id]);
      run.player.hp = run.player.maxHp = 1e9;
      const warden = spawnCutElite(run, 'warden', run.player.x, run.player.y);
      warden.wardActive = true;
      warden.wardTimer = 1e9;
      let started = false;
      for (let i = 0; i < 16 * 60 && !started; i++) {
        stepElite(run);
        started = run.enemies.eliteWarnings.some(w => w.move.cast.cardId === card.id);
      }
      expect(started, `${card.id} never started beside the warden`).toBe(true);
    }
  });

  it.each([['s_bull', 'w_drone'], ['w_drone', 's_bull']])(
    'starts both the dash and the summon in %s → %s order behind a warden',
    (first, second) => {
      const run = makeRun([first, second]);
      run.player.hp = run.player.maxHp = 1e9;
      const warden = spawnCutElite(run, 'warden', run.player.x, run.player.y);
      warden.wardActive = true;
      warden.wardTimer = 1e9;
      const started = new Set<string>();
      for (let i = 0; i < 30 * 60 && started.size < 2; i++) {
        stepElite(run);
        for (const w of run.enemies.eliteWarnings) started.add(w.move.cast.cardId);
      }
      expect([...started].sort()).toEqual([first, second].sort());
    },
  );

  it.each(['w_drone', 'w_turret', 's_cerberus'])(
    'keeps at most one living %s attachment per elite across 30 seconds',
    cardId => {
      const run = makeRun([cardId]);
      run.player.hp = run.player.maxHp = 1e9;
      const elite = spawnCutElite(run, 'hunter', 2000);
      let sawOne = false;
      for (let i = 0; i < 30 * 60; i++) {
        stepElite(run);
        const alive = run.summons.filter(s => s.fromCut && s.casterId === elite.casterId).length;
        expect(alive).toBeLessThanOrEqual(CUT_TUNING.eliteMaxSummons);
        if (alive > 0) sawOne = true;
      }
      expect(sawOne).toBe(true);
    },
  );

  it('drops a dashing elite lock and every leftover when the BOSS door opens', () => {
    const run = makeRun(['s_bull']);
    const elite = spawnCutElite(run, 'hunter', 2000);
    let dashing = false;
    for (let i = 0; i < 600 && !dashing; i++) {
      stepElite(run);
      dashing = (run.boss.dashes ?? []).some(d => d.casterId === elite.casterId);
    }
    expect(dashing).toBe(true);
    expect(elite.dashing).toBe(true);

    const casterId = elite.casterId!;
    run.zones.push({
      id: 1, cardId: 's_wall', source: 0, x: 2010, y: 0, radius: 40, damage: 1,
      tickInterval: 0.5, tickLeft: 0.5, timeLeft: 3, fromEnemy: true,
      castId: `elite:${casterId}:cut:s_wall`, casterId,
    });
    run.summons.push({
      id: 1, kind: 'w_drone', cardId: 'w_drone', source: 0, x: 2010, y: 0, facing: 0,
      hp: 10, maxHp: 10, radius: 8, timeLeft: 5, maxTime: 5, cooldownLeft: 0, damage: 5,
      fromCut: true, castId: `elite:${casterId}:cut:w_drone`, casterId,
    });
    run.enemies.enemies = [elite];
    // Keep the crowd share wide enough that this elite survives the shrink to the door.
    run.enemies.cap = 400;

    run.boss.portal = { x: run.player.x, y: run.player.y };
    expect(enterPortal(run)).toBe(true);
    expect(run.enemies.enemies.includes(elite)).toBe(true);
    expect(elite.dashing).toBe(false);
    expect(run.boss.dashes ?? []).toHaveLength(0);
    expect(run.enemies.eliteWarnings).toHaveLength(0);
    expect(run.zones.some(z => z.casterId === casterId)).toBe(false);
    expect(run.summons.some(s => s.casterId === casterId)).toBe(false);

    // Contact damage works again once the body is no longer dash-locked.
    run.player.safeFor = 0;
    run.player.x = elite.x;
    run.player.y = elite.y;
    const hp = run.player.hp;
    stepRun(run, { x: 0, y: 0 }, STEP);
    expect(run.player.hp).toBeLessThan(hp);
  });
});
