import { describe, expect, it } from 'vitest';
import { AI_TUNING, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, ENEMIES, LAYERS, LOOT, SUMMON_TUNING, XP_CURVE, allCards } from '../../../src/content';
import { cleanupDead, createRun, enemyContactDamage, placeEnemy, stepEnemies, stepPendingSplits, type Run } from '../../../src/game';
import { stepElitesMove, spawnElite } from '../../../src/game/enemies/elites';
import { enqueueSpawn, materializeSpawns, type SummonSpawnRequest } from '../../../src/game/combat/spawns';
import { stepSummonsConsume } from '../../../src/game/summons';

import { hurtEnemy } from '../../../src/game/combat/routing';

const def = (id: string) => ENEMIES.find(d => d.id === id)!;

function arena(): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 1, xpCurve: XP_CURVE, cards: allCards(),
    enemies: ENEMIES, bullets: BULLETS, loot: LOOT, combat: COMBAT_TUNING, ai: AI_TUNING,
    summonTuning: SUMMON_TUNING, cutMoves: CUT_MOVES,
  });
  run.player.hp = run.player.maxHp = 1000;
  return run;
}
const run1 = (run: Run, seconds: number) => { for (let i = 0; i < seconds * 60; i++) stepEnemies(run, 1 / 60); };

/** Lands one friendly summon through the queue (never writes run.summons). */
function summonAt(run: Run, x: number, y: number, overrides: Partial<Omit<SummonSpawnRequest, 'kind' | 'row'>> = {}): void {
  const row = allCards().find(c => c.id === 'w_drone')!.levels[0]!;
  enqueueSpawn(run, {
    kind: 'summon', owner: 'hero', cardId: 'w_drone', source: 0, x, y, facing: 0,
    hp: 100, radius: 12, maxTime: 30, damage: 5, speed: 0, armor: 0, row, ...overrides,
  });
  materializeSpawns(run);
}

describe('ranged enemies', () => {
  it('stop at their range, wind up, then fire a shot that can be dodged', () => {
    const run = arena(), r = def('ranged');
    const e = placeEnemy(run.enemies, r, 600, 0);
    run1(run, 20);
    const distance = Math.hypot(e.x - run.player.x, e.y - run.player.y);
    expect(distance).toBeLessThan(r.attackRange! * 1.2);
    expect(distance).toBeGreaterThan(r.attackRange! * 0.8);
  });

  it('fires nothing while the hero is off screen', () => {
    const run = arena();
    placeEnemy(run.enemies, def('ranged'), 3000, 0).speed = 0;
    run1(run, 5);
    expect(run.enemyShots).toHaveLength(0);
  });

  it('shows a wind-up first and fires only when it ends', () => {
    const run = arena(), r = def('ranged');
    const e = placeEnemy(run.enemies, r, 320, 0);
    let windupSeen = false, firedAt = -1;
    for (let i = 0; i < 300 && firedAt < 0; i++) {
      stepEnemies(run, 1 / 60);
      if (e.phase === 'windup') windupSeen = true;
      if (run.enemyShots.length > 0) firedAt = i / 60;
    }
    expect(windupSeen).toBe(true);
    expect(firedAt).toBeGreaterThanOrEqual(r.windup! - 0.05);
  });

  it('hurts the hero when a shot lands, once', () => {
    const run = arena(), r = def('ranged');
    run.enemyShots.push({ x: 0, y: 0, dx: 1, dy: 0, speed: 100, left: 100, radius: 6, damage: r.damage });
    run1(run, 0.1);
    expect(run.player.hp).toBeLessThan(1000);
    expect(run.enemyShots).toHaveLength(0);
  });

  it('drops a shot that flew its full range', () => {
    const run = arena();
    run.enemyShots.push({ x: 500, y: 500, dx: 1, dy: 0, speed: 200, left: 50, radius: 6, damage: 10 });
    run1(run, 1);
    expect(run.enemyShots).toHaveLength(0);
    expect(run.player.hp).toBe(1000);
  });
});

describe('chargers', () => {
  it('lock a line during the wind-up, rush along it, then are stunned', () => {
    const run = arena(), c = def('charger');
    const e = placeEnemy(run.enemies, c, 250, 0);
    stepEnemies(run, 1 / 60);
    expect(e.phase).toBe('windup');
    const locked = [e.dirX, e.dirY];
    run.player.x = 0; run.player.y = 300; // the hero moves; the line does not
    const phases = new Set<string>();
    for (let i = 0; i < 180 && !phases.has('recover'); i++) { stepEnemies(run, 1 / 60); phases.add(e.phase!); }
    expect([e.dirX, e.dirY]).toEqual(locked);
    expect([...phases]).toEqual(expect.arrayContaining(['windup', 'dash', 'recover']));
    expect(e.y).toBeCloseTo(0, 0);
  });

  it('wind up for at least the warning every heavy attack gets', () => {
    expect(def('charger').chargeWindup!).toBeGreaterThanOrEqual(0.6);
  });
});

describe('bombers', () => {
  it('light a fuse near the hero, then blow up for damage', () => {
    const run = arena(), b = def('bomber');
    const e = placeEnemy(run.enemies, b, b.fuseRange! - 1, 0);
    stepEnemies(run, 1 / 60);
    expect(e.phase).toBe('fuse');
    expect(run.player.hp).toBe(1000);
    run1(run, b.fuse! + 0.1);
    expect(e.hp).toBe(0);
    expect(run.player.hp).toBeLessThan(1000);
  });

  it('do not blow up when killed during the fuse', () => {
    const run = arena(), b = def('bomber');
    const e = placeEnemy(run.enemies, b, b.fuseRange! - 1, 0);
    stepEnemies(run, 1 / 60);
    e.hp = 0;
    run1(run, b.fuse! + 0.1);
    expect(run.player.hp).toBe(1000);
  });
});

describe('wardens', () => {
  it('take a share off the damage of enemies near them, and not off far ones', () => {
    const run = arena(), w = def('warden');
    const near = placeEnemy(run.enemies, def('chaser'), 100, 0), far = placeEnemy(run.enemies, def('chaser'), 2000, 0);
    placeEnemy(run.enemies, w, 150, 0);
    stepEnemies(run, 1 / 60);
    const hp = near.hp, hpFar = far.hp;
    hurtEnemy(near, 20); hurtEnemy(far, 20);
    expect(hp - near.hp).toBeCloseTo(20 * (1 - w.auraReduction!));
    expect(hpFar - far.hp).toBe(20);
  });

  it('do not stack: two wardens give the strongest share, not both', () => {
    const run = arena(), w = def('warden');
    const e = placeEnemy(run.enemies, def('chaser'), 100, 0);
    placeEnemy(run.enemies, w, 150, 0); placeEnemy(run.enemies, w, 160, 0);
    stepEnemies(run, 1 / 60);
    expect(e.reduction).toBeCloseTo(w.auraReduction!);
  });
});

describe('splitters', () => {
  it('leave their pieces where they fell after splitDelay, and the pieces do not split again', () => {
    const run = arena(), s = def('splitter');
    const e = placeEnemy(run.enemies, s, 400, 300);
    e.hp = 0;
    cleanupDead(run.enemies, run.enemyDefs);
    expect(run.enemies.enemies).toHaveLength(0);
    expect(run.enemies.pendingSplits).toHaveLength(1);
    for (let i = 0; i < Math.ceil((s.splitDelay ?? 0.35) * 60) + 1; i++) stepPendingSplits(run, 1 / 60);
    const pieces = run.enemies.enemies;
    expect(pieces).toHaveLength(s.splitCount!);
    expect(pieces.every(p => p.kind === s.splitInto && p.x === 400 && p.y === 300 && p.armor === 0)).toBe(true);
    pieces.forEach(p => { p.hp = 0; });
    cleanupDead(run.enemies, run.enemyDefs);
    expect(run.enemies.enemies).toHaveLength(0);
  });
});

describe('contact', () => {
  it('still hurts the hero when a plain chaser touches them', () => {
    const run = arena();
    placeEnemy(run.enemies, def('chaser'), 5, 0);
    enemyContactDamage(run);
    expect(run.player.hp).toBeLessThan(1000);
  });
});

describe('summon taunt (U12, KTD8)', () => {
  it('chases a friendly summon behind it when the weighted distance beats the hero', () => {
    const run = arena();
    const e = placeEnemy(run.enemies, def('chaser'), 200, 0);
    summonAt(run, 300, 0); // 100 away, weighted 70 < 200 to the hero
    run1(run, 0.5);
    expect(e.x).toBeGreaterThan(200); // walked away from the hero, toward the summon
  });

  it('keeps BOSSes, bombers and hostile summons off the taunt list', () => {
    const run = arena();
    const boss = placeEnemy(run.enemies, def('chaser'), 200, 0);
    boss.boss = true;
    summonAt(run, 300, 0);
    run1(run, 0.5);
    expect(boss.x).toBeLessThan(200);

    const run2 = arena();
    const bomb = placeEnemy(run2.enemies, def('bomber'), 200, 0);
    summonAt(run2, 300, 0);
    stepEnemies(run2, 1 / 60);
    expect(bomb.x).toBeLessThan(200);

    const run3 = arena();
    const plain = placeEnemy(run3.enemies, def('chaser'), 200, 0);
    summonAt(run3, 300, 0, { owner: 'enemy' });
    expect(run3.summons[0]!.fromCut).toBe(true);
    run1(run3, 0.5);
    expect(plain.x).toBeLessThan(200);
  });

  it('lets a friendly summon eat an enemy shot before it reaches the hero', () => {
    const run = arena();
    summonAt(run, 50, 0);
    const summon = run.summons[0]!;
    run.enemyShots.push({ x: 20, y: 0, dx: 1, dy: 0, speed: 600, left: 400, radius: 6, damage: 10 });
    run1(run, 0.2);
    expect(run.enemyShots).toHaveLength(0);
    expect(run.summonHits).toHaveLength(1);
    expect(run.player.hp).toBe(1000);
    stepSummonsConsume(run);
    expect(summon.hp).toBeLessThan(100);
  });

  it('makes elite Hunter and Warden chase a taunting summon too', () => {
    const wardenRun = arena();
    summonAt(wardenRun, 300, 0);
    const warden = spawnElite(wardenRun, 'warden', 200, 0)!;
    stepElitesMove(wardenRun, 0.5);
    expect(warden.x).toBeGreaterThan(200);

    const hunterRun = arena();
    summonAt(hunterRun, 300, 0);
    const hunter = spawnElite(hunterRun, 'hunter', 200, 0)!;
    for (let i = 0; i < 90; i++) stepElitesMove(hunterRun, 1 / 60);
    expect(hunter.x).toBeGreaterThan(200);
  });
});
