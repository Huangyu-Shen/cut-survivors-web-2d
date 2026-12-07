import { describe, expect, it } from 'vitest';
import { BOSSES, BOSS_SCALING, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING, ENEMIES, LAYERS, LOOT, XP_CURVE, allCards } from '../../../src/content';
import { bossEnemy, createRun, enterPortal, hasNextLayer, remainingCuts, stepRun, type Run } from '../../../src/game';
import { layerTime } from '../../../src/game/world/run';
import { ownMoves } from '../../../src/game/boss/moves';

const NO_INPUT = { vx: 0, vy: 0 };
const STEP = 1 / 60;

function makeRun(): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 5, xpCurve: XP_CURVE, cards: allCards(),
    enemies: ENEMIES, bullets: BULLETS, loot: LOOT, bossDefs: BOSSES, cutMoves: CUT_MOVES,
    combat: COMBAT_TUNING, cutTuning: CUT_TUNING, bossScaling: BOSS_SCALING,
  });
  run.player.maxHp = run.player.hp = 100000;
  return run;
}

/** Steps with only the BOSS left standing, so the crowd does not matter. */
function tick(run: Run, steps = 1): void {
  for (let i = 0; i < steps; i++) { run.enemies.enemies = run.enemies.enemies.filter(e => e.boss); stepRun(run, NO_INPUT, STEP); }
}

/** Plays the cheat route: wait for the portal, walk in, confirm, and kill the BOSS. */
function beatFloor(run: Run): void {
  const def = BOSSES[run.layerIndex]!;
  run.clock.elapsed = run.layerStart + def.portal.appearAt;
  tick(run);
  run.player.x = run.boss.portal!.x; run.player.y = run.boss.portal!.y;
  tick(run);
  enterPortal(run);
  bossEnemy(run)!.hp = 0;
  tick(run);
}

describe('moving through the floors', () => {
  it('has a BOSS for every floor', () => {
    expect(BOSSES.map(b => b.layer)).toEqual(LAYERS.map(l => l.id));
  });

  it('beating the first BOSS leads to floor two with the crowd cleared and part of the lost health back', () => {
    const run = makeRun();
    run.player.maxHp = 200;
    run.player.hp = 100;
    run.gold = 77;
    run.cards.sealed.push('w_volley');
    beatFloor(run);
    expect(run.layerIndex).toBe(1);
    expect(run.phase).toBe('field');
    expect(run.result).toBeNull();
    expect(run.player.hp).toBe(100 + 100 * BOSSES[0]!.healShare);
    expect(run.gold).toBeGreaterThanOrEqual(77);
    expect(run.cards.sealed).toEqual(['w_volley']);
    expect(run.cardStates.length).toBeGreaterThan(0);
    expect(run.enemies.enemies.filter(e => e.boss)).toEqual([]);
  });

  it('counts the next floor from its own start: portal, crowd curve and BOSS', () => {
    const run = makeRun();
    beatFloor(run);
    expect(layerTime(run)).toBeCloseTo(0, 1);
    expect(run.boss.portal).toBeNull();
    run.clock.elapsed = run.layerStart + BOSSES[1]!.portal.appearAt;
    tick(run);
    expect(run.boss.portal).not.toBeNull();
  });

  it('ends in victory only after the last floor', () => {
    const run = makeRun();
    beatFloor(run); expect(hasNextLayer(run)).toBe(true);
    beatFloor(run); expect(run.layerIndex).toBe(2); expect(hasNextLayer(run)).toBe(false);
    expect(run.result).toBeNull();
    beatFloor(run);
    expect(run.phase).toBe('settlement');
    expect(run.result).toBe('victory');
  });

  it('gives the later BOSSes more health than the first', () => {
    const run = makeRun();
    const hp: number[] = [];
    for (let i = 0; i < 3; i++) {
      run.clock.elapsed = run.layerStart + BOSSES[i]!.portal.appearAt;
      tick(run);
      run.player.x = run.boss.portal!.x; run.player.y = run.boss.portal!.y;
      tick(run);
      enterPortal(run);
      hp.push(run.boss.maxHp);
      bossEnemy(run)!.hp = 0;
      tick(run);
    }
    expect(hp[1]).toBeGreaterThan(hp[0]!);
    expect(hp[2]).toBeGreaterThan(hp[1]!);
  });

  it('keeps unused cuts: the budget grows with each floor', () => {
    const run = makeRun();
    expect(remainingCuts(run)).toBe(3);
    run.layerIndex = 1;
    expect(remainingCuts(run)).toBe(5);
    run.cards.sealed.push('a');
    run.layerIndex = 2;
    expect(remainingCuts(run)).toBe(5);
  });

  it('brings in splitters and chargers on floor two, wardens and bombers on floor three', () => {
    const seen = (floor: number): Set<string> => {
      const run = makeRun();
      run.layerIndex = floor - 1;
      run.clock.elapsed = 200;
      run.layerStart = 0;
      for (let i = 0; i < 60 * 30; i++) { run.player.hp = run.player.maxHp; stepRun(run, NO_INPUT, STEP); }
      return new Set(run.enemies.enemies.map(e => e.kind));
    };
    expect(seen(1).has('splitter') || seen(1).has('charger') || seen(1).has('warden') || seen(1).has('bomber')).toBe(false);
    expect(seen(2).has('warden') || seen(2).has('bomber')).toBe(false);
    expect(seen(2).has('splitter') || seen(2).has('charger')).toBe(true);
    expect(seen(3).has('warden') || seen(3).has('bomber')).toBe(true);
  });

  it('makes the crowd bigger on later floors at the same time into the floor', () => {
    const crowd = (floor: number): number => {
      const run = makeRun();
      run.layerIndex = floor - 1;
      for (let i = 0; i < 60 * 20; i++) { run.player.hp = run.player.maxHp; stepRun(run, NO_INPUT, STEP); }
      return run.enemies.enemies.length;
    };
    expect(crowd(2)).toBeGreaterThan(crowd(1));
    expect(crowd(3)).toBeGreaterThan(crowd(2));
  });
});

describe('every BOSS move', () => {
  const rng = (): number => 0.37;

  it('builds only finite shapes, for any hero position', () => {
    for (const def of BOSSES) {
      for (const move of ownMoves(def.moves)) {
        const hazards = move.hazards(100, -50, rng, { x: -300, y: 220 });
        expect(hazards.length, `${def.id}/${move.id}`).toBeGreaterThan(0);
        for (const h of hazards) for (const v of Object.values(h)) if (typeof v === 'number') expect(Number.isFinite(v), `${def.id}/${move.id}`).toBe(true);
      }
    }
  });

  it('warns at least the minimum, with scheduled moves and one core critical entry', () => {
    for (const def of BOSSES) {
      const moves = ownMoves(def.moves);
      const critical = ownMoves(def.critical.moves);
      expect(moves.every(m => m.warning >= 0.6), def.id).toBe(true);
      expect(critical.every(m => m.warning >= 0.6), def.id).toBe(true);
      expect(def.critical.entry.length, def.id).toBeLessThanOrEqual(1);
      expect(moves.length, def.id).toBeGreaterThanOrEqual(2);
      expect(critical.length, def.id).toBeGreaterThanOrEqual(2);
    }
    expect(BOSSES.map(def => def.critical.entry.length)).toEqual([0, 0, 1]);
  });

  it('aims the second floor charge at the hero and keeps the barrage rays apart', () => {
    const [, prism] = BOSSES;
    const moves = ownMoves(prism!.moves);
    const charge = moves.find(m => m.id === 'rebound-charge')!.hazards(0, 0, rng, { x: 400, y: 0 });
    expect(charge[0]).toMatchObject({ shape: 'line', y1: 0, y2: 0 });
    const barrage = moves.find(m => m.id === 'prism-barrage')!.hazards(0, 0, rng, { x: 400, y: 0 });
    expect(barrage.length).toBeGreaterThanOrEqual(4);
  });
});
