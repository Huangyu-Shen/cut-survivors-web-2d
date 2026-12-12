// U7: cut summons land as red, destructible attachments. One body owns their HP, they never
// count as crowd/kills/loot, and the caster's death removes every leftover in the same step.
import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, DIFFICULTY, BOSS_SUMMON_TUNING, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING,
  DEBUFF_TUNING, ENEMIES, LAYERS, LOOT, PICKUP_TUNING, SUMMON_TUNING, TRIGGER_TUNING, XP_CURVE, ZONE_TUNING,
  
} from '../../../src/content';
import { bossEnemy, createRun, enterPortal, placeEnemy, stepRun, type Run, type SummonInstance } from '../../../src/game';
import { countEnemiesByKind, type EnemyInstance } from '../../../src/game/enemies/runtime';
import { enqueueSpawn, materializeSpawns } from '../../../src/game/combat/spawns';
import { fillField, launch } from '../../../src/game/combat/bullets';
import type { Shot } from '../../../src/game/cards';
import { legacyCards, teachBoss } from '../../fixtures/legacy-cards';

const STEP = 1 / 60, ZERO = { x: 0, y: 0 };
const CARDS = legacyCards();
const DEF = BOSSES[0]!;
const CARD = (id: string) => CARDS.find(c => c.id === id)!;
const ROW = (id: string) => CARD(id).levels[0]!;

function makeRun(sealed: string[] = []): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 61, xpCurve: XP_CURVE, cards: CARDS,
    enemies: ENEMIES, bullets: BULLETS, loot: LOOT, combat: COMBAT_TUNING, bossDefs: BOSSES,
    bossScaling: BOSS_SCALING, difficulty: DIFFICULTY, cutMoves: CUT_MOVES, cutTuning: CUT_TUNING, summonTuning: SUMMON_TUNING,
    pickupTuning: PICKUP_TUNING, zoneTuning: ZONE_TUNING, debuffTuning: DEBUFF_TUNING,
    triggerTuning: TRIGGER_TUNING, bossSummonTuning: BOSS_SUMMON_TUNING,
  });
  run.cards.sealed.push(...sealed);
  teachBoss(run, sealed);
  run.cardStates.length = 0;
  run.player.hp = run.player.maxHp = 1e6;
  run.player.armor = 0; run.player.shield = 0; run.player.dodge = 0;
  return run;
}

function startFight(run: Run, layerIndex = 0): void {
  run.layerIndex = layerIndex;
  const def = BOSSES[layerIndex]!;
  run.clock.elapsed = def.portal.appearAt;
  const tick = (): void => { run.enemies.enemies = run.enemies.enemies.filter(e => e.boss); stepRun(run, ZERO, STEP); };
  tick();
  run.player.x = run.boss.portal!.x; run.player.y = run.boss.portal!.y;
  tick();
  enterPortal(run);
  run.boss.cap = 0;
  run.player.x = 800; run.player.y = 450;
}

function pinBoss(run: Run, dx: number): void {
  const boss = bossEnemy(run)!;
  boss.x = run.player.x + dx; boss.y = run.player.y;
  boss.speed = 0; boss.damage = 0;
  run.boss.tracks.own.moves = [];
  run.boss.tracks.cut.wait = 0;
}

const KEEP_FIGHT = (e: EnemyInstance): boolean => e.boss === true || e.proxyOf !== undefined || e.hp <= 0;

function stepOnce(run: Run, move = ZERO, keep: (e: EnemyInstance) => boolean = KEEP_FIGHT): void {
  run.enemies.enemies = run.enemies.enemies.filter(keep);
  stepRun(run, move, STEP);
}

function advance(run: Run, seconds: number, move = ZERO, keep: (e: EnemyInstance) => boolean = KEEP_FIGHT): void {
  for (let i = 0; i < Math.round(seconds / STEP); i++) stepOnce(run, move, keep);
}

function castUntilSummon(run: Run, seconds = 5): SummonInstance[] {
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    stepOnce(run);
    const summons = run.summons.filter(s => s.fromCut === true);
    if (summons.length > 0) {
      // Freeze the cut track: later re-casts would pollute the scenario under test.
      run.boss.tracks.cut.moves = [];
      run.boss.tracks.cut.wait = 1e9;
      return summons;
    }
  }
  throw new Error('cut summon never landed');
}

function proxyOf(run: Run, summon: SummonInstance): { hp: number; x: number; y: number; proxyOf?: number } {
  const body = run.enemies.enemies.find(e => e.proxyOf === summon.id);
  expect(body, `proxy body for summon ${summon.id}`).toBeDefined();
  return body!;
}

function cutSummonRequest(run: Run, cardId: string, x: number, y: number, castId = 'cast:test') {
  enqueueSpawn(run, {
    kind: 'summon', owner: 'boss', cardId, source: 0, x, y, facing: 0,
    hp: 10, radius: 12, maxTime: 10, damage: 6, speed: 0, armor: 0, row: {},
    castId, casterId: 1, archetype: 'melee',
  });
}

describe('U7 hostile attachments behave as real enemies', () => {
  it('chases the hero, not a closer crowd enemy, and its contact hurts', () => {
    const run = makeRun(['s_cerberus']);
    startFight(run); pinBoss(run, 600);
    const [summon] = castUntilSummon(run);
    const body = proxyOf(run, summon!);
    const decoy = placeEnemy(run.enemies, ENEMIES.find(e => e.id === 'chaser')!, body.x + 20, body.y);
    decoy.hp = 1e9; decoy.speed = 0; decoy.damage = 0;
    const keep = (e: EnemyInstance): boolean => e.boss === true || e.proxyOf !== undefined || e === decoy || e.hp <= 0;
    const heroDist = Math.hypot(summon!.x - run.player.x, summon!.y - run.player.y);
    const decoyDist = Math.hypot(summon!.x - decoy.x, summon!.y - decoy.y);
    advance(run, 0.5, ZERO, keep);
    expect(Math.hypot(summon!.x - run.player.x, summon!.y - run.player.y)).toBeLessThan(heroDist);
    expect(Math.hypot(summon!.x - decoy.x, summon!.y - decoy.y)).toBeGreaterThan(decoyDist);

    const hp = run.player.hp;
    let drops = 0;
    for (let i = 0; i < Math.round(8 / STEP) && drops < 2; i++) {
      const before = run.player.hp;
      stepOnce(run, ZERO, keep);
      if (run.player.hp < before) drops += 1;
    }
    expect(drops).toBe(2);
    expect(hp - run.player.hp).toBe(28); // s_cerberus contact 14, twice
  }, 60_000);

  it('ranged attachments keep their range and shoot the hero', () => {
    const run = makeRun(['w_drone']);
    startFight(run); pinBoss(run, 700);
    const summons = castUntilSummon(run);
    expect(summons.length).toBeLessThanOrEqual(CUT_MOVES.caps.summonsPerCast);
    summons.forEach(s => expect(s.speed).toBeLessThanOrEqual(CUT_MOVES.caps.summonSpeed));
    const hp = run.player.hp;
    let sawShot = false;
    for (let i = 0; i < Math.round(8 / STEP) && run.player.hp === hp; i++) {
      stepOnce(run);
      if (run.enemyShots.some(s => s.castId !== undefined)) sawShot = true;
    }
    expect(sawShot).toBe(true);
    expect(run.player.hp).toBeLessThan(hp);
  }, 60_000);

  it('turrets never move and still fire at the hero', () => {
    const run = makeRun(['w_turret']);
    startFight(run); pinBoss(run, 300);
    const summons = castUntilSummon(run);
    const start = summons.map(s => [s.x, s.y]);
    advance(run, 1);
    summons.forEach((s, i) => expect([s.x, s.y]).toEqual(start[i]));
    summons.forEach(s => expect(s.speed).toBe(0));
    expect(run.enemyShots.some(s => s.castId !== undefined)).toBe(true);
  }, 60_000);
});

describe('U7 the proxy body is destructible by every hero source', () => {
  function withSummon(): { run: Run; summon: SummonInstance; body: ReturnType<typeof proxyOf> } {
    const run = makeRun(['s_cerberus']);
    startFight(run); pinBoss(run, 600);
    const [summon] = castUntilSummon(run);
    // Step the BOSS off its own summon so hero fire cannot be absorbed by the boss body.
    bossEnemy(run)!.x += 300;
    return { run, summon: summon!, body: proxyOf(run, summon!) };
  }

  it('dies to a flying player bullet', () => {
    const { run, summon, body } = withSummon();
    fillField(run.field, run.enemies, run.player.x, run.player.y);
    const shot: Shot = {
      x: body.x - 60, y: body.y, dx: 1, dy: 0, speed: 600, range: 200, damage: 999, pierce: 0,
      homing: false, source: 0,
    };
    launch(run, run.field, [shot]);
    advance(run, 0.3);
    expect(body.hp).toBeLessThanOrEqual(0);
    expect(run.summons.some(s => s === summon)).toBe(false);
  });

  it('dies to hero melee and to a hero zone', () => {
    const melee = withSummon();
    fillField(melee.run.field, melee.run.enemies, melee.run.player.x, melee.run.player.y);
    launch(melee.run, melee.run.field, [{
      x: melee.body.x, y: melee.body.y, dx: 1, dy: 0, speed: 0, range: 30, damage: 999, pierce: 0, homing: false, source: 0,
    }]);
    stepOnce(melee.run);
    expect(melee.run.summons.some(s => s === melee.summon)).toBe(false);

    const zone = withSummon();
    enqueueSpawn(zone.run, {
      kind: 'zone', owner: 'hero', cardId: 'w_gas', source: 0,
      x: zone.body.x, y: zone.body.y, radius: 40, damage: 999, tickInterval: 1, duration: 2,
    });
    stepOnce(zone.run);
    expect(zone.run.summons.some(s => s === zone.summon)).toBe(false);
  });

  it('dies to a friendly summon', () => {
    const { run, summon, body } = withSummon();
    enqueueSpawn(run, {
      kind: 'summon', owner: 'hero', cardId: 's_firefly', source: 0,
      x: body.x - 100, y: body.y, facing: 0, hp: 100, radius: 12, maxTime: 10,
      damage: 999, speed: 0, armor: 0, row: ROW('s_firefly'),
    });
    materializeSpawns(run);
    for (let i = 0; i < Math.round(3 / STEP) && body.hp > 0; i++) stepOnce(run);
    expect(body.hp).toBeLessThanOrEqual(0);
    expect(run.summons.some(s => s === summon)).toBe(false);
  }, 60_000);
});

describe('U7 attachments pay nothing and consume no caps', () => {
  it('a killed attachment changes no XP, gold, loot, kill count or split progress', () => {
    const run = makeRun(['s_firefly']);
    startFight(run); pinBoss(run, 600);
    const [summon] = castUntilSummon(run);
    const body = proxyOf(run, summon!);
    const before = {
      xp: run.xp, gold: run.gold, pickups: run.pickups.length, kills: run.kills,
      leftover: run.leftoverKills, killEvents: run.killEvents.length,
    };
    fillField(run.field, run.enemies, run.player.x, run.player.y);
    launch(run, run.field, [{
      x: body.x, y: body.y, dx: 1, dy: 0, speed: 0, range: 30, damage: 999, pierce: 0, homing: false, source: 0,
    }]);
    stepOnce(run);
    expect(run.xp).toBe(before.xp);
    expect(run.gold).toBe(before.gold);
    expect(run.pickups).toHaveLength(before.pickups);
    expect(run.kills).toBe(before.kills);
    expect(run.leftoverKills).toBe(before.leftover);
    expect(run.killEvents).toHaveLength(before.killEvents);
    expect((run.pendingSpawns ?? []).filter(r => r.kind === 'summon')).toHaveLength(0);
  });

  it('does not count as crowd or consume the hero summon quota', () => {
    const run = makeRun([]);
    for (const castId of ['a', 'b']) {
      for (let i = 0; i < 3; i++) cutSummonRequest(run, 's_duck', 200 + i * 10, 200, castId);
    }
    materializeSpawns(run);
    const attachments = run.summons.filter(s => s.fromCut === true);
    expect(attachments).toHaveLength(CUT_MOVES.caps.summonsOnScreen);
    expect(countEnemiesByKind(run.enemies.enemies).size).toBe(0);

    for (const id of ['s_firefly', 's_duck', 'w_drone', 'w_turret']) {
      for (let i = 0; i < 5; i++) {
        enqueueSpawn(run, {
          kind: 'summon', owner: 'hero', cardId: id, source: 0, x: 400 + i * 4, y: 400, facing: 0,
          hp: 10, radius: 12, maxTime: 10, damage: 1, speed: 0, armor: 0, row: ROW(id),
        });
      }
    }
    stepRun(run, ZERO, STEP);
    expect(run.summons.filter(s => s.fromCut !== true)).toHaveLength(SUMMON_TUNING.maxTotal);
  }, 60_000);

  it('survives the portal crowd trim without being deleted', () => {
    const run = makeRun([]);
    for (const castId of ['a', 'b']) {
      for (let i = 0; i < 3; i++) cutSummonRequest(run, 's_duck', 100 + i * 10, 100, castId);
    }
    materializeSpawns(run);
    for (let i = 0; i < 40; i++) placeEnemy(run.enemies, ENEMIES.find(e => e.id === 'chaser')!, 300 + i, 300);
    run.boss.portal = { x: run.player.x, y: run.player.y };
    expect(enterPortal(run)).toBe(true);
    expect(run.enemies.enemies.filter(e => e.proxyOf !== undefined)).toHaveLength(6);
    expect(run.enemies.enemies.filter(e => e.proxyOf === undefined && e.boss !== true).length).toBeLessThanOrEqual(run.boss.cap);
  });
});

describe('U7 caster death', () => {
  it('removes every attachment and its body in the same step, on the final floor', () => {
    const run = makeRun(['w_drone']);
    startFight(run, 2);
    const boss = bossEnemy(run)!;
    boss.speed = 0; boss.damage = 0;
    run.boss.tracks.own.moves = [];
    run.boss.tracks.cut.wait = 0;
    castUntilSummon(run);
    // A live shot owned by the caster, plus the attachments themselves.
    run.enemyShots.push({
      x: run.player.x + 100, y: run.player.y, dx: -1, dy: 0, speed: 100, left: 500,
      radius: 5, damage: 10, castId: 'cast:test', casterId: run.boss.casterId,
    });
    fillField(run.field, run.enemies, run.player.x, run.player.y);
    launch(run, run.field, [{
      x: boss.x, y: boss.y, dx: 1, dy: 0, speed: 0, range: 30, damage: boss.hp + 10000, pierce: 0, homing: false, source: 0,
    }]);
    stepOnce(run);
    expect(run.result).toBe('victory');
    expect(run.summons.filter(s => s.fromCut === true)).toHaveLength(0);
    expect(run.enemies.enemies.filter(e => e.proxyOf !== undefined)).toHaveLength(0);
    expect(run.enemyShots).toHaveLength(0);
    const hp = run.player.hp;
    advance(run, 3);
    expect(run.player.hp).toBe(hp);
  }, 60_000);
});
