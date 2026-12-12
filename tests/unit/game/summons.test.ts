// M2 summon core (plan U8–U12): classification, queue materialization and caps, damage,
// exit/split, taunt focus, the six archetype engines, deployment and p_leftover credits.
import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, DIFFICULTY, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING, ENEMIES, LAYERS, LOOT,
  PICKUP_TUNING, SUMMON_TUNING, XP_CURVE, ZONE_TUNING, 
} from '../../../src/content';
import { advanceLayer } from '../../../src/game/layers/transition';
import { createRun, materializeSpawns, type Run } from '../../../src/game';
import { enqueueSpawn, type SummonSpawnRequest } from '../../../src/game/combat/spawns';
import { classify, damageSummon, focusOf, queueSummonHit, reapSummons, splitOnExit, summonRoom } from '../../../src/game/summons';
import { stepSummonsConsume, stepSummonsMove, stepSummonsProduce } from '../../../src/game/summons/engine';
import { spendSummonCredits } from '../../../src/game/summons/credits';
import { summonRequests } from '../../../src/game/summons/deploy';
import { summon } from '../../../src/game/cards/summon';
import type { CardWorld } from '../../../src/game/cards';
import type { EnemyInstance } from '../../../src/game/enemies/runtime';
import type { SummonInstance } from '../../../src/game/world/contracts';
import { legacyCards } from '../../fixtures/legacy-cards';

const CARDS = legacyCards();
const card = (id: string) => CARDS.find(c => c.id === id)!;
const rowOf = (id: string, level = 0) => card(id).levels[level]!;
const chaser = ENEMIES.find(e => e.id === 'chaser')!;

function arena(held: string[] = []): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 1, xpCurve: XP_CURVE, cards: CARDS, enemies: ENEMIES,
    bullets: BULLETS, combat: COMBAT_TUNING, loot: LOOT, pickupTuning: PICKUP_TUNING,
    summonTuning: SUMMON_TUNING, zoneTuning: ZONE_TUNING, bossDefs: BOSSES,
    bossScaling: BOSS_SCALING, difficulty: DIFFICULTY, cutMoves: CUT_MOVES, cutTuning: CUT_TUNING,
  });
  run.cardStates.length = 0;
  for (const id of held) run.cardStates.push({ card: card(id), level: 0, source: run.cardStates.length, wait: 0 });
  return run;
}

interface SummonOverrides extends Partial<Omit<SummonSpawnRequest, 'kind' | 'row'>> {
  row?: Readonly<Record<string, number>>;
}

/** Lands one summon through the real spawn queue (never writes run.summons directly). */
function placeSummon(run: Run, overrides: SummonOverrides = {}): SummonInstance {
  const row = overrides.row ?? rowOf('w_drone');
  enqueueSpawn(run, {
    kind: 'summon', owner: 'hero', cardId: 'w_drone', source: 0,
    x: 0, y: 0, facing: 0, hp: 40, radius: 12, maxTime: 10, damage: 10, speed: 0, armor: 0,
    ...overrides, row,
  });
  materializeSpawns(run);
  return run.summons[run.summons.length - 1]!;
}

function placeEnemy(run: Run, x: number, y: number, overrides: Partial<EnemyInstance> = {}): EnemyInstance {
  const enemy: EnemyInstance = { kind: chaser.id, ai: chaser.ai, x, y, hp: 1e6, radius: 12, speed: 0, damage: 0, armor: 0, flash: 0, windup: 0, chargeTimer: 0, ...overrides };
  run.enemies.enemies.push(enemy);
  return enemy;
}

describe('summon classification (KTD7)', () => {
  const expected: Record<string, string> = {
    w_drone: 'shooter', w_turret: 'shooter', s_bull: 'charger', s_duck: 'melee', s_firefly: 'shooter',
    s_mistletoe: 'pulse', s_imp: 'bomber', s_hopper: 'hopper', s_boar: 'pulse', s_hero: 'melee', s_cerberus: 'shooter',
  };
  it('classifies all 11 summon cards by their row fields, in the plan order', () => {
    for (const [id, archetype] of Object.entries(expected)) expect(classify(rowOf(id)), id).toBe(archetype);
  });

  it('classifies every one of the 55 summon levels and throws once the archetype fields are gone', () => {
    const summonCards = CARDS.filter(c => c.template === 'summon');
    expect(summonCards).toHaveLength(11);
    expect(summonCards.reduce((n, c) => n + c.levels.length, 0)).toBe(55);
    for (const c of summonCards) {
      for (let level = 0; level < c.levels.length; level++) expect(() => classify(c.levels[level]!), `${c.id} L${level}`).not.toThrow();
      const stripped = { ...c.levels[0] };
      for (const key of ['explosionRadius', 'chargeSpeed', 'hopInterval', 'attackInterval', 'pulse', 'fireRate']) delete stripped[key];
      expect(() => classify(stripped), c.id).toThrow(/archetype/);
    }
  });

  it('throws on a row with no archetype field instead of guessing', () => {
    expect(() => classify({ damage: 1 })).toThrow(/archetype/);
  });
});

describe('spawn queue and caps (U8/U9, R9)', () => {
  it('lands queued summons and folds owner into fromCut for enemy and boss cuts', () => {
    const run = arena();
    placeSummon(run, { owner: 'hero' });
    placeSummon(run, { owner: 'enemy' });
    placeSummon(run, { owner: 'boss' });
    expect(run.summons).toHaveLength(3);
    expect(run.summons[0]!.fromCut).toBeUndefined();
    expect(run.summons[1]!.fromCut).toBe(true);
    expect(run.summons[2]!.fromCut).toBe(true);
    expect(new Set(run.summons.map(s => s.id)).size).toBe(3);
  });

  it('drops requests beyond the per-kind cap and the total cap', () => {
    const run = arena();
    for (let i = 0; i < SUMMON_TUNING.maxPerKind + 5; i++) placeSummon(run, { cardId: 'w_drone' });
    expect(run.summons.filter(s => s.kind === 'w_drone')).toHaveLength(SUMMON_TUNING.maxPerKind);
    let n = 0;
    while (run.summons.length < SUMMON_TUNING.maxTotal) placeSummon(run, { cardId: `s_${n++}` });
    placeSummon(run, { cardId: 's_overflow' });
    expect(run.summons).toHaveLength(SUMMON_TUNING.maxTotal);
  });

  it('reports room as the tighter cap, counting queued but unlanded units', () => {
    const run = arena();
    expect(summonRoom(run, 'w_drone')).toBe(SUMMON_TUNING.maxPerKind);
    for (let i = 0; i < 4; i++) enqueueSpawn(run, { ...summonRequests(run, 'w_drone', 0, rowOf('w_drone'), [{ x: 0, y: 0, facing: 0 }])[0]! });
    expect(summonRoom(run, 'w_drone')).toBe(SUMMON_TUNING.maxPerKind - 4);
    materializeSpawns(run);
    expect(summonRoom(run, 'w_drone')).toBe(SUMMON_TUNING.maxPerKind - 4);
  });

  it('never lands summons when tuning is absent (feature disabled)', () => {
    const run = createRun({ character: CHARACTERS[0]!, layers: LAYERS, seed: 1 });
    enqueueSpawn(run, {
      kind: 'summon', owner: 'hero', cardId: 'w_drone', source: 0, x: 0, y: 0, facing: 0,
      hp: 10, radius: 10, maxTime: 5, damage: 1, speed: 0, armor: 0, row: rowOf('w_drone'),
    });
    materializeSpawns(run);
    expect(run.summons).toHaveLength(0);
  });
});

describe('summon damage (U8, R8)', () => {
  it('applies armour with a floor of one and then grants a short invulnerability', () => {
    const run = arena();
    const s = placeSummon(run, { hp: 100, armor: 5 });
    expect(damageSummon(run, s, 10)).toBe(5);
    expect(s.hp).toBe(95);
    expect(s.invulnLeft).toBeCloseTo(SUMMON_TUNING.invulnSeconds);
    expect(damageSummon(run, s, 50)).toBe(0);
    s.invulnLeft = 0;
    expect(damageSummon(run, s, 2)).toBe(1);
  });

  it('keeps only the highest queued hit per summon and settles it once in Phase 4', () => {
    const run = arena();
    const s = placeSummon(run, { hp: 100 });
    queueSummonHit(run, s, 5);
    queueSummonHit(run, s, 9);
    queueSummonHit(run, s, 3);
    expect(run.summonHits).toHaveLength(1);
    expect(run.summonHits![0]!.raw).toBe(9);
    stepSummonsConsume(run);
    expect(s.hp).toBe(91);
    expect(run.summonHits).toHaveLength(0);
  });
});

describe('summon exit and split (U8, AE4)', () => {
  const firefly = () => rowOf('s_firefly');

  it('splits a friendly firefly on death into splitCount children, once per departure', () => {
    const run = arena();
    const parent = placeSummon(run, { cardId: 's_firefly', row: firefly(), hp: 30, maxTime: 10, damage: 12 });
    parent.hp = 0;
    parent.timeLeft = 0; // both conditions in the same step: still one split
    const kills = run.kills, pickups = run.pickups.length;
    reapSummons(run);
    expect(run.summons).toHaveLength(0);
    expect(run.pendingSpawns).toHaveLength(firefly().splitCount!);
    expect(run.kills).toBe(kills);
    expect(run.pickups).toHaveLength(pickups);
    materializeSpawns(run);
    const children = run.summons.filter(s => s.cardId === 's_firefly');
    expect(children).toHaveLength(firefly().splitCount!);
    for (const child of children) {
      expect(child.splitDone).toBe(true);
      expect(child.maxHp).toBeCloseTo(30 * SUMMON_TUNING.splitChildShare);
      expect(child.damage).toBeCloseTo(12 * SUMMON_TUNING.splitChildShare);
      expect(child.maxTime).toBeCloseTo(10 * SUMMON_TUNING.splitChildShare);
    }
    children.forEach(child => { child.hp = 0; });
    reapSummons(run);
    expect(run.pendingSpawns).toHaveLength(0);
  });

  it('splits on lifetime expiry too, and never for hostiles or already-split units', () => {
    const run = arena();
    placeSummon(run, { cardId: 's_firefly', row: firefly(), hp: 30, maxTime: 1 }).timeLeft = 0;
    reapSummons(run);
    expect(run.pendingSpawns).toHaveLength(firefly().splitCount!);
    materializeSpawns(run);

    const hostile = placeSummon(run, { cardId: 's_firefly', row: firefly(), hp: 0, owner: 'enemy' });
    expect(hostile.fromCut).toBe(true);
    reapSummons(run);
    expect(run.pendingSpawns).toHaveLength(0);
    expect(run.summons.filter(s => s.cardId === 's_firefly' && !s.fromCut)).toHaveLength(firefly().splitCount!);
    expect(run.summons.filter(s => s.fromCut)).toHaveLength(1);
  });

  it('splitOnExit is idempotent on an already split parent', () => {
    const run = arena();
    const parent = placeSummon(run, { cardId: 's_firefly', row: firefly(), hp: 0 });
    splitOnExit(run, parent);
    splitOnExit(run, parent);
    expect(run.pendingSpawns).toHaveLength(firefly().splitCount!);
  });
});

describe('enemy focus with taunt (U12, KTD8)', () => {
  it('returns the hero with no summons, for BOSSes, and for bombers', () => {
    const run = arena();
    const e = placeEnemy(run, 200, 0);
    expect(focusOf(run, e)).toBe(run.player);
    placeSummon(run, { x: 300, y: 0 });
    expect(focusOf(run, e)).not.toBe(run.player);
    expect(focusOf(run, { ...e, boss: true })).toBe(run.player);
    expect(focusOf(run, { ...e, ai: 'bomb' })).toBe(run.player);
  });

  it('prefers a summon when its weighted distance beats the hero', () => {
    const run = arena();
    const e = placeEnemy(run, 200, 0);
    const s = placeSummon(run, { x: 300, y: 0 });
    expect(focusOf(run, e)).toBe(s);
    expect(focusOf(run, { ...e, boss: true })).toBe(run.player);
    expect(focusOf(run, { ...e, ai: 'bomb' })).toBe(run.player);
    const hostile = placeSummon(run, { x: 300, y: 0, owner: 'enemy' });
    expect(focusOf(run, e)).toBe(s);
    expect(hostile.fromCut).toBe(true);
  });

  it('ignores summons outside the aggro radius', () => {
    const run = arena();
    const e = placeEnemy(run, 0, 0);
    placeSummon(run, { x: SUMMON_TUNING.aggroRadius + 50, y: 0 });
    expect(focusOf(run, e)).toBe(run.player);
  });

  it('breaks equal weighted distances by summon id, independent of array order', () => {
    const run = arena();
    const e = placeEnemy(run, 200, 0);
    const first = placeSummon(run, { x: 300, y: 0 });
    placeSummon(run, { x: 200, y: 100 });
    placeSummon(run, { x: 200, y: -100 });
    expect(focusOf(run, e)).toBe(first);
    run.summons.reverse();
    expect(focusOf(run, e)).toBe(first);
    run.summons.sort((a, b) => b.id - a.id);
    expect(focusOf(run, e)).toBe(first);
  });
});

describe('archetype engines (U10/U11)', () => {
  it('shooters fire a flying shot once their cooldown is ready', () => {
    const run = arena();
    const s = placeSummon(run, { row: rowOf('w_drone') });
    placeEnemy(run, 200, 0);
    stepSummonsProduce(run, 1 / 60);
    expect(run.pendingShots).toHaveLength(1);
    expect(run.pendingShots[0]!.speed).toBeGreaterThan(0);
    expect(run.pendingShots[0]!.range).toBe(rowOf('w_drone').range);
    expect(run.pendingShots[0]!.source).toBe(s.source);
  });

  it('pulses only when an enemy stands inside the row range', () => {
    const run = arena();
    placeSummon(run, { row: rowOf('s_mistletoe') });
    placeEnemy(run, rowOf('s_mistletoe').range! + 50, 0);
    stepSummonsProduce(run, 1 / 60);
    expect(run.pendingShots).toHaveLength(0);
    run.enemies.enemies[0]!.x = 60;
    stepSummonsProduce(run, 1 / 60);
    expect(run.pendingShots).toHaveLength(1);
    expect(run.pendingShots[0]!.speed).toBe(0);
    expect(run.pendingShots[0]!.range).toBe(rowOf('s_mistletoe').range);
    expect(run.pendingShots[0]!.slow).toBe(rowOf('s_mistletoe').slowPercent);
  });

  it('melee units swing at the distance they stopped at, aimed at the real target', () => {
    const run = arena();
    const s = placeSummon(run, { row: rowOf('s_duck') });
    const enemy = placeEnemy(run, 0 + s.radius + 12 + SUMMON_TUNING.meleeReach - 1, 0);
    stepSummonsProduce(run, 1 / 60);
    expect(run.pendingShots).toHaveLength(1);
    expect(run.pendingShots[0]!.range).toBeCloseTo(s.radius + enemy.radius + SUMMON_TUNING.meleeReach);
    expect(run.pendingShots[0]!.targets).toEqual([enemy]);
    expect(run.pendingShots[0]!.speed).toBe(0);
  });

  it('chargers rush once per cooldown and hit each crossed enemy only once', () => {
    const run = arena();
    placeSummon(run, { row: rowOf('s_bull'), x: 0, y: 0 });
    placeEnemy(run, 100, 0);
    let hits = 0;
    for (let i = 0; i < 40; i++) {
      stepSummonsMove(run, 1 / 60);
      run.pendingShots.length = 0;
      stepSummonsProduce(run, 1 / 60);
      hits += run.pendingShots.length;
    }
    expect(hits).toBe(1);
  });

  it('hoppers leave the ground and stomp on landing', () => {
    const run = arena();
    placeSummon(run, { row: rowOf('s_hopper'), x: 0, y: 0 });
    placeEnemy(run, 200, 0);
    let airborne = false, stomped = false;
    const landings: number[] = [];
    for (let i = 0; i < 180; i++) {
      stepSummonsMove(run, 1 / 60);
      if (run.summons[0]?.landed) landings.push(i);
      run.pendingShots.length = 0;
      stepSummonsProduce(run, 1 / 60);
      if ((run.summons[0]?.hopZ ?? 0) > 0) airborne = true;
      if (run.pendingShots.some(s => s.range === SUMMON_TUNING.hopLandRadius)) stomped = true;
    }
    expect(airborne).toBe(true);
    expect(stomped).toBe(true);
    // One full hop cycle is exactly hopInterval, not hopInterval + air time (review P2-2).
    expect(landings.length).toBeGreaterThanOrEqual(2);
    const period = (landings[landings.length - 1]! - landings[0]!) / (landings.length - 1) / 60;
    expect(period).toBeCloseTo(rowOf('s_hopper').hopInterval!, 1);
  });

  it('bombers explode on contact or timeout, but not when enemy damage kills them', () => {
    const run = arena();
    const touching = placeSummon(run, { row: rowOf('s_imp'), x: 0, y: 0 });
    placeEnemy(run, 10, 0);
    stepSummonsProduce(run, 1 / 60);
    expect(run.pendingShots).toHaveLength(1);
    expect(run.pendingShots[0]!.range).toBe(rowOf('s_imp').explosionRadius);
    expect(touching.hp).toBe(0);

    run.pendingShots.length = 0;
    const dead = placeSummon(run, { row: rowOf('s_imp'), x: 500, y: 0 });
    dead.hp = 0;
    stepSummonsProduce(run, 1 / 60);
    expect(run.pendingShots).toHaveLength(0);

    const timeout = placeSummon(run, { row: rowOf('s_imp'), x: 500, y: 0 });
    timeout.timeLeft = 0;
    stepSummonsProduce(run, 1 / 60);
    expect(run.pendingShots).toHaveLength(1);
  });
});

describe('summon deployment behaviour (U9, AS3)', () => {
  const behaviour = summon();
  function world(enemy: boolean, room: number) {
    const specs: Parameters<CardWorld['summon']>[0][] = [];
    const made: CardWorld = {
      hero: { x: 0, y: 0, faceX: 1, faceY: 0 },
      nearest: () => (enemy ? { x: 100, y: 0 } : null),
      shoot: () => {}, zone: () => {},
      summon: spec => { specs.push(spec); },
      summonRoom: () => room,
      summonSeek: 480,
      hasTakenDamage: () => false,
      grantGold: () => {}, lastKills: () => 0, heroSpeed: () => 0, rng: () => 0,
    };
    return { made, specs };
  }

  it('stays ready without starting its cooldown when no enemy is near', () => {
    const { made, specs } = world(false, 3);
    const state = { card: card('w_drone'), level: 0, source: 0, wait: 0 };
    behaviour(state, rowOf('w_drone'), made, 1 / 60);
    expect(specs).toHaveLength(0);
    expect(state.wait).toBe(0);
  });

  it('keeps its cooldown when every slot is full', () => {
    const { made, specs } = world(true, 0);
    const state = { card: card('w_drone'), level: 0, source: 0, wait: 0 };
    behaviour(state, rowOf('w_drone'), made, 1 / 60);
    expect(specs).toHaveLength(0);
    expect(state.wait).toBe(0);
  });

  it('deploys min(row.count, room) and starts the cooldown', () => {
    const { made, specs } = world(true, 1);
    const state = { card: card('w_drone'), level: 2, source: 0, wait: 0 };
    const row = rowOf('w_drone', 2);
    behaviour(state, row, made, 1 / 60);
    expect(specs).toHaveLength(1);
    expect(specs[0]!.count).toBe(Math.min(row.count!, 1));
    expect(specs[0]!.damage).toBe(row.damage);
    expect(state.wait).toBe(row.cooldown);
    expect(state.redeployTotal).toBe(row.cooldown);
    expect(state.redeployLeft).toBe(row.cooldown);
  });
});

describe('s_hero inheritance (AS5)', () => {
  it('takes a share of player HP, armour and speed', () => {
    const run = arena();
    run.player.maxHp = 200;
    run.player.hp = 200;
    run.player.armor = 10;
    run.player.speed = 300;
    const row = rowOf('s_hero');
    const request = summonRequests(run, 's_hero', 0, row, [{ x: 0, y: 0, facing: 0 }])[0]!;
    expect(request.hp).toBeCloseTo(200 * row.inheritPercent!);
    expect(request.armor).toBeCloseTo(10 * row.inheritPercent!);
    expect(request.speed).toBeCloseTo(300 * row.inheritPercent!);
    expect(request.maxTime).toBeCloseTo(row.duration!);
  });
});

describe('p_leftover credits (U9, AS2)', () => {
  it('turns credits into小鬼 only while the bomber card is held and slots remain', () => {
    const run = arena(['p_leftover']);
    run.summonCredits = 4;
    spendSummonCredits(run);
    expect(run.pendingSpawns).toHaveLength(0);

    run.cardStates.push({ card: card('s_imp'), level: 0, source: 1, wait: 0 });
    spendSummonCredits(run);
    expect(run.pendingSpawns).toHaveLength(4);
    expect(run.summonCredits).toBe(0);
    expect(run.pendingSpawns!.every(r => r.kind === 'summon' && r.cardId === 's_imp')).toBe(true);
  });

  it('keeps unspent credits when the slots are full', () => {
    const run = arena(['s_imp']);
    run.summonCredits = 10;
    for (let i = 0; i < SUMMON_TUNING.maxPerKind; i++) placeSummon(run, { cardId: 's_imp', row: rowOf('s_imp') });
    spendSummonCredits(run);
    expect(run.pendingSpawns).toHaveLength(0);
    expect(run.summonCredits).toBe(10);
  });
});

describe('M1 review hygiene that M2 depends on', () => {
  it('evicts the shortest existing hero zone before a new short zone is pushed', () => {
    const run = arena();
    const zoneReq = (duration: number, x: number) => ({
      kind: 'zone' as const, owner: 'hero' as const, cardId: 'w_gas', source: 0,
      x, y: 0, radius: 100, damage: 1, tickInterval: 1, duration,
    });
    // Fill the cap; one existing zone has the shortest life.
    for (let i = 0; i < ZONE_TUNING.maxTotal - 1; i++) enqueueSpawn(run, zoneReq(30, i * 10));
    enqueueSpawn(run, zoneReq(0.5, 900));
    materializeSpawns(run);
    expect(run.zones).toHaveLength(ZONE_TUNING.maxTotal);
    // A brand-new short zone must land; the shortest existing zone makes room for it.
    enqueueSpawn(run, zoneReq(0.1, 1000));
    materializeSpawns(run);
    expect(run.zones.some(z => z.x === 1000 && z.timeLeft === 0.1)).toBe(true);
    expect(run.zones.some(z => z.x === 900)).toBe(false);
    expect(run.zones.length).toBe(ZONE_TUNING.maxTotal);
  });

  it('clears zones, pending spawns and summons when the floor changes', () => {
    const run = arena();
    placeSummon(run);
    enqueueSpawn(run, { kind: 'zone', owner: 'hero', cardId: 'w_gas', source: 0, x: 0, y: 0, radius: 10, damage: 1, tickInterval: 1, duration: 1 });
    queueSummonHit(run, run.summons[0]!, 5);
    materializeSpawns(run);
    expect(run.zones).toHaveLength(1);
    advanceLayer(run, BOSSES[0]!);
    expect(run.zones).toHaveLength(0);
    expect(run.pendingSpawns).toHaveLength(0);
    expect(run.summons).toHaveLength(0);
    expect(run.summonHits).toHaveLength(0);
  });
});
