import { describe, expect, it } from 'vitest';
import { BULLETS, CHARACTERS, COMBAT_TUNING, ENEMIES, LAYERS, LOOT, PICKUP_TUNING, XP_CURVE, ZONE_TUNING } from '../../../src/content';
import { createRun, refreshRunStats, type Run } from '../../../src/game';
import { buildCardStates, stepRunCards, type CardWorld } from '../../../src/game/cards';
import { fillField } from '../../../src/game/combat/bullets';
import { enqueueSpawn, materializeSpawns } from '../../../src/game/combat/spawns';
import { blockEnemyShot, reapZones, stepZones } from '../../../src/game/combat/zones';
import type { EnemyShot } from '../../../src/game/enemies/ai';
import { legacyCards } from '../../fixtures/legacy-cards';

const CARDS = legacyCards();
const def = ENEMIES[0]!;

function arena(enemies: [number, number][] = []): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 1, xpCurve: XP_CURVE, cards: CARDS, enemies: ENEMIES,
    bullets: BULLETS, combat: COMBAT_TUNING, loot: LOOT, zoneTuning: ZONE_TUNING, pickupTuning: PICKUP_TUNING,
  });
  run.cardStates.length = 0;
  for (const [x, y] of enemies) run.enemies.enemies.push({ kind: def.id, ai: def.ai, x, y, hp: 1000, radius: 12, speed: 0, damage: 0, armor: 0, flash: 0, windup: 0, chargeTimer: 0 });
  fillField(run.field, run.enemies, 0, 0);
  return run;
}

function fakeWorld(): CardWorld {
  return { hero: { x: 0, y: 0, faceX: 1, faceY: 0 }, nearest: () => null, shoot: () => {}, zone: () => {}, summon: () => {}, summonRoom: () => 0, hasTakenDamage: () => false, grantGold: () => {}, lastKills: () => 0, heroSpeed: () => 0, rng: () => 0 };
}

/** Runs the zone phase for `seconds` at the fixed 60 fps step, reaping each step like stepRun. */
function tick(run: Run, seconds: number): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) { stepZones(run, 1 / 60); reapZones(run); }
}

const zoneReq = (over: Partial<Parameters<typeof enqueueSpawn>[1]> = {}) => ({
  kind: 'zone' as const, owner: 'hero' as const, cardId: 'w_gas', source: 0,
  x: 0, y: 0, radius: 140, damage: 6, tickInterval: 0.5, duration: 3, ...over,
});

describe('persistent ground zones (U4)', () => {
  it('Covers F2. w_gas ticks on landing then every 0.5 s, seven times, and is reaped at 3 s', () => {
    const run = arena([[50, 0]]);
    enqueueSpawn(run, zoneReq());
    materializeSpawns(run);
    expect(run.zones).toHaveLength(1);
    tick(run, 3);
    expect(run.enemies.enemies[0]!.hp).toBe(1000 - 6 * 7);
    expect(run.zones).toHaveLength(0);
  });

  it('p_duration stretches the zone life by its share', () => {
    const run = arena([]);
    run.cardStates = buildCardStates(['w_gas', 'p_duration'], CARDS);
    refreshRunStats(run);
    stepRunCards(run, run.cardStates, fakeWorld(), 1 / 60, run.pendingShots);
    materializeSpawns(run);
    expect(run.zones[0]!.timeLeft).toBeCloseTo(3.3);
    tick(run, 3);
    expect(run.zones).toHaveLength(1);
    tick(run, 0.3);
    expect(run.zones).toHaveLength(0);
  });

  it('keeps its centre fixed and hurts enemies that walk in later', () => {
    const run = arena([[400, 0]]);
    enqueueSpawn(run, zoneReq({ damage: 10 }));
    materializeSpawns(run);
    tick(run, 1);
    expect(run.enemies.enemies[0]!.hp).toBe(1000);
    // An enemy enters the stationary zone after it landed.
    run.enemies.enemies[0]!.x = 50;
    fillField(run.field, run.enemies, 0, 0);
    tick(run, 0.5);
    expect(run.enemies.enemies[0]!.hp).toBeLessThan(1000);
  });

  it('refreshes slow on every tick', () => {
    const run = arena([[50, 0]]);
    enqueueSpawn(run, zoneReq({ slow: 0.25, slowFor: 1 }));
    materializeSpawns(run);
    tick(run, 0.5);
    expect(run.enemies.enemies[0]!.slowBy).toBe(0.25);
    expect(run.enemies.enemies[0]!.slowLeft).toBeGreaterThan(0);
  });

  it('w_fan pulses only inside its arc, count times across the duration', () => {
    const inside: [number, number] = [100 * Math.cos(0.3), 100 * Math.sin(0.3)];
    const outside: [number, number] = [100 * Math.cos(0.6), 100 * Math.sin(0.6)];
    const run = arena([inside, [-100, 0], outside]);
    enqueueSpawn(run, zoneReq({ cardId: 'w_fan', damage: 9, radius: 140, duration: 0.8, tickInterval: 0.16, arc: 0.8, aimX: 1, aimY: 0 }));
    materializeSpawns(run);
    tick(run, 0.8);
    expect(run.enemies.enemies[0]!.hp).toBe(1000 - 9 * 5);
    expect(run.enemies.enemies[1]!.hp).toBe(1000);
    expect(run.enemies.enemies[2]!.hp).toBe(1000);
    expect(run.zones).toHaveLength(0);
  });

  it('Covers R2. s_wall eats enemy shots and falls after its block budget, hurting nobody', () => {
    const run = arena([[50, 0]]);
    enqueueSpawn(run, zoneReq({ cardId: 's_wall', damage: 0, radius: 120, duration: 3, tickInterval: 0.3, blockCount: 5 }));
    materializeSpawns(run);
    const shot = (): EnemyShot => ({ x: 0, y: 0, dx: 1, dy: 0, speed: 0, left: 100, radius: 6, damage: 10 });
    for (let i = 0; i < 5; i++) {
      expect(blockEnemyShot(run, shot())).toBe(true);
    }
    expect(run.zones[0]!.blockLeft).toBe(0);
    reapZones(run);
    expect(run.zones).toHaveLength(0);
    expect(blockEnemyShot(run, shot())).toBe(false);
    tick(run, 1);
    expect(run.enemies.enemies[0]!.hp).toBe(1000);
  });

  it('evicts the shortest-lived hero zone when over the cap', () => {
    const run = arena([]);
    for (let i = 0; i < ZONE_TUNING.maxTotal; i++) {
      enqueueSpawn(run, zoneReq({ duration: 3 + i * 0.1 }));
    }
    materializeSpawns(run);
    expect(run.zones).toHaveLength(ZONE_TUNING.maxTotal);
    enqueueSpawn(run, zoneReq({ duration: 10 }));
    materializeSpawns(run);
    expect(run.zones).toHaveLength(ZONE_TUNING.maxTotal);
    // The shortest-lived (duration 3) was evicted, not the new long one.
    expect(run.zones.some(z => z.timeLeft === 10)).toBe(true);
    expect(run.zones.some(z => z.timeLeft === 3)).toBe(false);
  });

  it('Covers R9. an enemy-owned zone lands hostile and hurts the hero, not enemies', () => {
    const run = arena([[50, 0]]);
    run.player.hp = 200;
    enqueueSpawn(run, zoneReq({ owner: 'enemy', damage: 12, radius: 200 }));
    materializeSpawns(run);
    expect(run.zones[0]!.fromEnemy).toBe(true);
    stepZones(run, 1 / 60);
    expect(run.pendingHeroHit?.raw).toBe(12);
    expect(run.enemies.enemies[0]!.hp).toBe(1000);
  });

  it('lands a queued zone only on the next step, not the one it was enqueued in', () => {
    const run = arena([]);
    enqueueSpawn(run, zoneReq());
    expect(run.zones).toHaveLength(0);
    materializeSpawns(run);
    expect(run.zones).toHaveLength(1);
    expect(run.pendingSpawns).toHaveLength(0);
  });
});