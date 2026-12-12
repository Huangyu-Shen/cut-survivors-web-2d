// U4: the shared dash primitive really moves the caster, hits at most once on the way out,
// re-warns every segment of a hopper, and never writes NaN for a zero-length aim.
import { teachBoss } from '../../fixtures/legacy-cards';
import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, DIFFICULTY, BOSS_SUMMON_TUNING, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING,
  DEBUFF_TUNING, ENEMIES, LAYERS, LOOT, PICKUP_TUNING, SUMMON_TUNING, TRIGGER_TUNING, XP_CURVE, ZONE_TUNING,
  allCards,
} from '../../../src/content';
import { bossEnemy, createRun, enterPortal, stepRun, type Run } from '../../../src/game';
import { startDash } from '../../../src/game/boss/dash';
import type { EnemyInstance } from '../../../src/game/enemies/runtime';

const STEP = 1 / 60, ZERO = { x: 0, y: 0 };
const CARDS = allCards();
const DEF = BOSSES[0]!;

function options(sealed: string[]) {
  return {
    character: CHARACTERS[0]!, layers: LAYERS, seed: 31, xpCurve: XP_CURVE, cards: CARDS,
    enemies: ENEMIES, bullets: BULLETS, loot: LOOT, combat: COMBAT_TUNING, bossDefs: BOSSES,
    bossScaling: BOSS_SCALING, difficulty: DIFFICULTY, cutMoves: CUT_MOVES, cutTuning: CUT_TUNING, summonTuning: SUMMON_TUNING,
    pickupTuning: PICKUP_TUNING, zoneTuning: ZONE_TUNING, debuffTuning: DEBUFF_TUNING,
    triggerTuning: TRIGGER_TUNING, bossSummonTuning: BOSS_SUMMON_TUNING,
  } as const;
}

function makeRun(sealed: string[] = []): Run {
  const run = createRun(options(sealed));
  run.cards.sealed.push(...sealed);
  teachBoss(run, sealed);
  run.cardStates.length = 0;
  run.player.hp = run.player.maxHp = 1e6;
  run.player.armor = 0; run.player.shield = 0; run.player.dodge = 0;
  return run;
}

function startFight(run: Run): void {
  run.clock.elapsed = DEF.portal.appearAt;
  const tick = (): void => { run.enemies.enemies = run.enemies.enemies.filter(e => e.boss); stepRun(run, ZERO, STEP); };
  tick();
  run.player.x = run.boss.portal!.x; run.player.y = run.boss.portal!.y;
  tick();
  enterPortal(run);
  run.boss.cap = 0;
  run.player.x = 800; run.player.y = 450;
}

function pinBoss(run: Run, dx: number): EnemyInstance {
  const boss = bossEnemy(run)!;
  boss.x = run.player.x + dx; boss.y = run.player.y;
  boss.speed = 0; boss.damage = 0;
  run.boss.tracks.own.moves = [];
  run.boss.tracks.cut.wait = 0;
  return boss;
}

function advance(run: Run, seconds: number, move = ZERO, keep: (e: EnemyInstance) => boolean = e => e.boss || e.proxyOf !== undefined): void {
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    run.enemies.enemies = run.enemies.enemies.filter(keep);
    stepRun(run, move, STEP);
  }
}

describe('U4 s_bull through the real fight', () => {
  it('moves the BOSS along the locked line and hurts a standing hero exactly once', () => {
    const run = makeRun(['s_bull']);
    startFight(run);
    const boss = pinBoss(run, -400);
    const startX = boss.x, hp = run.player.hp;
    let sawDash = false, endX = startX;
    for (let i = 0; i < Math.round(4 / STEP); i++) {
      run.enemies.enemies = run.enemies.enemies.filter(e => e.boss);
      stepRun(run, ZERO, STEP);
      if (boss.dashing) { sawDash = true; endX = boss.x; }
    }
    expect(sawDash).toBe(true);
    expect(endX).toBeGreaterThan(startX + 400);
    expect(endX).toBeLessThanOrEqual(startX + 500 + 1e-6);
    expect(hp - run.player.hp).toBe(20);
  });

  it('does no damage when the hero leaves the corridor during the warning', () => {
    const run = makeRun(['s_bull']);
    startFight(run);
    pinBoss(run, -400);
    const hp = run.player.hp;
    // 0.8s warning at 200 px/s = 160 px sideways, far outside halfWidth 28 + hero 14.
    advance(run, 0.8, { x: 0, y: 1 });
    advance(run, 3);
    expect(run.player.hp).toBe(hp);
  });

  it('re-warns every hopper segment for at least the minimum warning', () => {
    const run = makeRun(['s_hopper']);
    startFight(run);
    const boss = pinBoss(run, -400);
    let firstEnd = -1, secondStart = -1, rewarned = false;
    let wasDashing = false;
    for (let i = 0; i < Math.round(6 / STEP); i++) {
      run.enemies.enemies = run.enemies.enemies.filter(e => e.boss);
      stepRun(run, ZERO, STEP);
      if (run.boss.warnings.some(w => w.track === 'cut' && w.dashLeft !== undefined)) rewarned = true;
      const dashing = run.boss.dashes !== undefined && run.boss.dashes.length > 0;
      if (wasDashing && !dashing && firstEnd < 0) firstEnd = run.t;
      if (!wasDashing && dashing && firstEnd >= 0 && secondStart < 0) secondStart = run.t;
      wasDashing = dashing;
      if (secondStart >= 0) break;
    }
    expect(boss.x).not.toBe(-400);
    expect(rewarned).toBe(true);
    expect(firstEnd).toBeGreaterThan(0);
    expect(secondStart).toBeGreaterThan(0);
    expect(secondStart - firstEnd).toBeGreaterThanOrEqual(0.6);
  });
});

describe('U4 dash geometry without NaN', () => {
  const ANGLES = Array.from({ length: 12 }, (_, i) => (i / 12) * Math.PI * 2);

  function fieldRun(): Run {
    const run = createRun({
      character: CHARACTERS[0]!, layers: LAYERS, xpCurve: XP_CURVE, combat: COMBAT_TUNING,
      enemies: ENEMIES, bullets: BULLETS,
    });
    run.player.hp = run.player.maxHp = 1e6;
    run.player.armor = 0; run.player.shield = 0; run.player.dodge = 0;
    return run;
  }

  function bodyAt(run: Run, x: number, y: number, radius: number, damage = 0): EnemyInstance {
    const body: EnemyInstance = {
      kind: 'chaser', x, y, hp: 1e9, radius, speed: 500, damage,
      armor: 0, flash: 0, windup: 0, chargeTimer: 0,
    };
    run.enemies.enemies.push(body);
    return body;
  }

  it('hits exactly once from 12 non-axis angles at radius 78 and 92', () => {
    for (const radius of [78, 92]) {
      for (const angle of ANGLES) {
        const run = fieldRun();
        // Field centre so the first-step field clamp never bends the locked corridor.
        run.player.x = 800 + Math.cos(angle) * 100;
        run.player.y = 450 + Math.sin(angle) * 100;
        const body = bodyAt(run, 800, 450, radius);
        const hp = run.player.hp;
        startDash(run, {
          castId: 'geo', casterId: 1, body, dirX: Math.cos(angle), dirY: Math.sin(angle),
          distance: 300, speed: 300, halfWidth: 28, damage: 7, segments: 1, warning: 0,
        });
        advance(run, 1.5, ZERO, e => e === body);
        expect(Number.isFinite(body.x) && Number.isFinite(body.y)).toBe(true);
        expect(hp - run.player.hp).toBe(7);
      }
    }
  });

  it('never writes NaN when the hero stands on the BOSS centre', () => {
    const run = fieldRun();
    run.player.x = 800; run.player.y = 450;
    const body = bodyAt(run, 800, 450, 78);
    startDash(run, {
      castId: 'zero', casterId: 1, body, dirX: 0, dirY: 0,
      distance: 300, speed: 300, halfWidth: 28, damage: 7, segments: 1, warning: 0,
    });
    advance(run, 1.5, ZERO, e => e === body);
    expect(Number.isFinite(body.x) && Number.isFinite(body.y)).toBe(true);
    expect(run.player.hp).toBeLessThan(1e6);
  });

  it('still hits when one step crosses the hero, and never clamps an unbounded world', () => {
    const run = fieldRun();
    run.player.x = 810; run.player.y = 450;
    const body = bodyAt(run, 800, 450, 78);
    const hp = run.player.hp;
    startDash(run, {
      castId: 'fast', casterId: 1, body, dirX: 1, dirY: 0,
      distance: 400, speed: 20000, halfWidth: 28, damage: 7, segments: 1, warning: 0,
    });
    advance(run, 0.1, ZERO, e => e === body);
    expect(hp - run.player.hp).toBe(7);

    // The world has no field rectangle: a dash near the old edge still travels its full
    // distance instead of teleporting back inside (B1).
    const edge = fieldRun();
    const edgeBody = bodyAt(edge, 1500, 450, 78);
    startDash(edge, {
      castId: 'edge', casterId: 1, body: edgeBody, dirX: 1, dirY: 0,
      distance: 500, speed: 5000, halfWidth: 28, damage: 7, segments: 1, warning: 0,
    });
    edgeBody.speed = 0; // freeze the post-dash chase so the final landing spot is readable
    advance(edge, 0.5, ZERO, e => e === edgeBody);
    expect(edgeBody.x).toBeCloseTo(1500 + 500, 6);
    expect(Number.isFinite(edgeBody.x) && Number.isFinite(edgeBody.y)).toBe(true);
  });

  it('skips normal chasing and contact damage while the body is dashing', () => {
    const run = fieldRun();
    run.player.x = 300; run.player.y = 500;
    const body = bodyAt(run, 300, 300, 78);
    startDash(run, {
      castId: 'line', casterId: 1, body, dirX: 1, dirY: 0,
      distance: 300, speed: 300, halfWidth: 28, damage: 7, segments: 1, warning: 0,
    });
    let movedWhileDashing = false;
    for (let i = 0; i < Math.round(0.5 / STEP); i++) {
      run.enemies.enemies = run.enemies.enemies.filter(e => e === body);
      stepRun(run, ZERO, STEP);
      if (body.dashing) {
        movedWhileDashing = true;
        // A regular chase toward the hero below would bend the line in y.
        expect(body.y).toBe(300);
      }
    }
    expect(movedWhileDashing).toBe(true);

    const overlap = fieldRun();
    overlap.player.x = 300; overlap.player.y = 300;
    const tank = bodyAt(overlap, 300, 300, 78, 50);
    const hp = overlap.player.hp;
    startDash(overlap, {
      castId: 'contact', casterId: 1, body: tank, dirX: 1, dirY: 0,
      distance: 200, speed: 300, halfWidth: 28, damage: 7, segments: 1, warning: 0,
    });
    // Only the dash hit lands; the body's 50 contact damage is suppressed while dashing.
    advance(overlap, 0.1, ZERO, e => e === tank);
    expect(hp - overlap.player.hp).toBe(7);
  });
});
