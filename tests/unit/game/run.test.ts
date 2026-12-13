import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, DIFFICULTY, BULLETS, CHARACTERS, COMBAT_TUNING, ENEMIES, LAYERS, LOOT,
  PICKUP_TUNING, SCHOOLS, XP_CURVE, ZONE_TUNING,  type Character,
} from '../../../src/content';
import { STEP } from '../../../src/core';
import {
  EVT_BOSS_DEATH, EVT_HERO_HURT, EVT_HIT, EVT_KILL,
  createRun, enterPortal, movePlayer, queueHeroHit, refreshRunStats, stepRun,
  type InputState, type Run,
} from '../../../src/game';
import { buildCardStates } from '../../../src/game/cards';
import { legacyCards } from '../../fixtures/legacy-cards';

/** The two starting stances, looked up by their stable ids. */
function stance(id: 'precision' | 'barrage'): Character {
  const character = CHARACTERS.find(c => c.id === `sword-${id}`);
  if (!character) throw new Error(`missing test character ${id}`);
  return character;
}

/** A run with the content every later unit extends. */
function start(id: 'precision' | 'barrage' = 'precision'): Run {
  return createRun({ character: stance(id), layers: LAYERS, seed: 7 });
}

/** Advances the simulation without a browser or an app. */
function advance(run: Run, seconds: number, input: InputState = { x: 0, y: 0 }): void {
  for (let i = 0; i < Math.round(seconds / STEP); i++) stepRun(run, input, STEP);
}

describe('createRun', () => {
  it.each([
    ['precision', 400, 215, 'w_homing'],
    ['barrage', 270, 215, 'w_volley'],
  ] as const)('starts %s with its authored health, speed and weapon', (id, hp, speed, weapon) => {
    const run = start(id);
    expect(run.phase).toBe('field');
    expect(run.t).toBe(0);
    expect(run.player).toMatchObject({ hp, maxHp: hp, speed, armor: 0 });
    expect(run.cards.owned).toEqual([]);
    expect(run.startingWeapon).toBe(weapon);
    expect(run.rng()).toBe(start(id).rng());
  });

  it('places the hero at the origin of an unbounded field', () => {
    const run = start();
    expect(run.player.x).toBe(0);
    expect(run.player.y).toBe(0);
    expect(LAYERS[0]).toMatchObject({ index: 1, id: 'outer-rift' });
  });
});

describe('movePlayer', () => {
  it('normalizes diagonal movement and does not leave an unbounded map', () => {
    const run = start();
    movePlayer(run.player, { x: 1, y: 1 }, STEP);
    expect(Math.hypot(run.player.vx, run.player.vy)).toBeCloseTo(run.player.speed, 10);
    expect(run.player.x).toBeCloseTo(run.player.speed * STEP / Math.SQRT2, 10);
    expect(Number.isFinite(run.player.x)).toBe(true);
    movePlayer(run.player, { x: 0, y: 0 }, STEP);
    expect(run.player.vx).toBe(0);
    expect(run.player.vy).toBe(0);
  });
});

describe('stepRun', () => {
  it('repeats positions exactly for the same seed, stance, inputs and steps', () => {
    const a = start(), b = start();
    const input = { x: 1, y: 0 };
    advance(a, 2, input);
    advance(b, 1, input);
    advance(b, 1, input);
    expect(a.player.x).toBe(b.player.x);
    expect(a.player.y).toBe(b.player.y);
    expect(a.t).toBe(b.t);
  });

  it('advances the play clock only while the run is active', () => {
    const run = start();
    advance(run, 1);
    run.clock.paused = true;
    advance(run, 1);
    expect(run.t).toBeCloseTo(1, 10);
    expect(run.clock.elapsed).toBeCloseTo(1, 10);
    run.clock.paused = false;
    advance(run, 1);
    expect(run.t).toBeCloseTo(2, 10);
    expect(run.clock.elapsed).toBeCloseTo(2, 10);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, -1, 0])('ignores invalid dt %s without corrupting state', dt => {
    const run = start();
    run.player.safeFor = 0.6;
    stepRun(run, { x: 1, y: 0 }, dt);
    expect(run.player.x).toBe(0);
    expect(run.player.y).toBe(0);
    expect(run.player.safeFor).toBe(0.6);
    expect(run.clock.elapsed).toBe(0);
    expect(run.t).toBe(0);
  });

  it('ends the run once and stops advancing afterwards', () => {
    const run = start();
    advance(run, 1);
    run.phase = 'settlement';
    const x = run.player.x;
    advance(run, 10, { x: 1, y: 0 });
    expect(run.t).toBeCloseTo(1, 10);
    expect(run.player.x).toBe(x);
  });
});

describe('U1 contracts, 5-phase order, damageRecord and events', () => {
  it('rolls a deterministic subSchool different from mainSchool when schools are passed', () => {
    const run = createRun({ character: stance('precision'), layers: LAYERS, seed: 7, schools: SCHOOLS });
    const runAgain = createRun({ character: stance('precision'), layers: LAYERS, seed: 7, schools: SCHOOLS });
    expect(run.subSchool).not.toBeNull();
    expect(run.subSchool).not.toBe(stance('precision').school);
    expect(run.subSchool).toBe(runAgain.subSchool);
  });

  it('enforces 5-phase order: an enemy spawned and damaged on the same step records kill, damageRecord, and events', () => {
    const run = createRun({
      character: stance('precision'), layers: LAYERS, seed: 1, xpCurve: XP_CURVE,
      cards: legacyCards(), enemies: ENEMIES, bullets: BULLETS, loot: LOOT,
      combat: COMBAT_TUNING, bossDefs: BOSSES, bossScaling: BOSS_SCALING, difficulty: DIFFICULTY,
    });
    run.enemies.enemies.push({
      kind: 'chaser', x: 50, y: 0, hp: 1, radius: 10, speed: 0, damage: 0, armor: 0, flash: 0, windup: 0, chargeTimer: 0,
    });
    // Place hero at origin with card ready to fire; stepRun aims after move and records damage + kill in one step.
    for (let i = 0; i < 120 && run.kills === 0; i++) stepRun(run, { x: 0, y: 0 }, STEP);
    expect(run.kills).toBeGreaterThan(0);
    expect(run.damageRecord.hits[0]).toBeGreaterThan(0);
    expect(run.damageRecord.effective[0]).toBeGreaterThan(0);
    const kinds = Array.from(run.events.kind.slice(0, run.events.length));
    expect(kinds).toContain(EVT_HIT);
    expect(kinds).toContain(EVT_KILL);
  });

  it('resolves only the highest incoming hit per step and triggers onHeroHpDamage hook', () => {
    const run = createRun({
      character: stance('precision'), layers: LAYERS, seed: 1, combat: COMBAT_TUNING,
    });
    let hookCalls = 0;
    let lastHookHp = 0;
    run.onHeroHpDamage = (_r, hpLost) => { hookCalls += 1; lastHookHp = hpLost; };
    queueHeroHit(run, 6, 'enemy_shot');
    queueHeroHit(run, 18, 'boss_hazard', 0, 'slash');
    queueHeroHit(run, 10, 'enemy_contact');
    stepRun(run, { x: 0, y: 0 }, STEP);
    expect(run.player.maxHp - run.player.hp).toBe(18);
    expect(hookCalls).toBe(1);
    expect(lastHookHp).toBe(18);
    expect(run.telemetry.damageTaken).toBe(18);
    expect(run.telemetry.lastHitSource?.kind).toBe('boss_hazard');
    const kinds = Array.from(run.events.kind.slice(0, run.events.length));
    expect(kinds).toContain(EVT_HERO_HURT);
  });

  it('marks isBoss on BOSS killEvents and emits EVT_BOSS_DEATH for any floor BOSS', () => {
    const run = createRun({
      character: stance('precision'), layers: LAYERS, seed: 3, xpCurve: XP_CURVE,
      cards: legacyCards(), enemies: ENEMIES, bullets: BULLETS, loot: LOOT,
      bossDefs: BOSSES, combat: COMBAT_TUNING, bossScaling: BOSS_SCALING, difficulty: DIFFICULTY,
    });
    run.layerIndex = 1; // Floor 2 BOSS
    run.clock.elapsed = BOSSES[1]!.portal.appearAt;
    stepRun(run, { x: 0, y: 0 }, STEP);
    run.player.x = run.boss.portal!.x;
    run.player.y = run.boss.portal!.y;
    stepRun(run, { x: 0, y: 0 }, STEP);
    enterPortal(run);
    const foe = run.enemies.enemies.find(e => e.boss)!;
    foe.hp = 0;
    run.events.clear();
    stepRun(run, { x: 0, y: 0 }, STEP);
    expect(run.killEvents.some(k => k.isBoss === true)).toBe(true);
    const kinds = Array.from(run.events.kind.slice(0, run.events.length));
    expect(kinds).toContain(EVT_BOSS_DEATH);
  });
});

describe('stepRun zone wiring (U4)', () => {
  const def = ENEMIES[0]!;
  function runWith(held: string[], enemies: [number, number][] = []): Run {
    const run = createRun({
      character: stance('precision'), layers: LAYERS, seed: 1, xpCurve: XP_CURVE, cards: legacyCards(), enemies: ENEMIES,
      bullets: BULLETS, combat: COMBAT_TUNING, loot: LOOT, zoneTuning: ZONE_TUNING, pickupTuning: PICKUP_TUNING,
    });
    run.cardStates = buildCardStates(held, legacyCards());
    refreshRunStats(run);
    for (const [x, y] of enemies) run.enemies.enemies.push({ kind: def.id, ai: def.ai, x, y, hp: 1000, radius: 12, speed: 0, damage: 0, armor: 0, flash: 0, windup: 0, chargeTimer: 0 });
    return run;
  }

  it('a persistent card lands a zone on the next step and ticks it through the run', () => {
    const run = runWith(['w_gas'], [[50, 0]]);
    const target = run.enemies.enemies[0]!;
    stepRun(run, { x: 0, y: 0 }, STEP);
    expect(run.zones).toHaveLength(0);
    stepRun(run, { x: 0, y: 0 }, STEP);
    expect(run.zones.length).toBeGreaterThan(0);
    expect(run.pendingSpawns).toHaveLength(0);
    for (let i = 0; i < 120; i++) stepRun(run, { x: 0, y: 0 }, STEP);
    expect(target.hp).toBeLessThan(1000);
  });

  it('an instant area card still fires a shot, not a zone (regression)', () => {
    const run = runWith(['w_icespike'], [[50, 0]]);
    const target = run.enemies.enemies[0]!;
    for (let i = 0; i < 10; i++) stepRun(run, { x: 0, y: 0 }, STEP);
    expect(run.zones).toHaveLength(0);
    expect(target.hp).toBeLessThan(1000);
  });
});
