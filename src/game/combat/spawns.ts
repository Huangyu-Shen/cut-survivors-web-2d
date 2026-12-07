// Spawn request queue (plan U4/KTD2). Cards and (later) BOSS behaviours never write
// run.zones / run.summons directly; they enqueue a request and materializeSpawns lands
// it in Phase 1, so the strict spawn → move → produce → consume → cleanup order holds
// and a new entity is only seen by behaviours on the next step. Serves R1, R9, R14.
// The owner folds to the frozen flags: hero leaves them unset, enemy/boss set fromEnemy.
import type { ActiveZone } from '../world/contracts';
import type { Run } from '../world/run';

/** Who asked for the spawn; enemy and boss both land as hostile (Area B tells them apart). */
export type SpawnOwner = 'hero' | 'enemy' | 'boss';

/** A persistent ground zone request. The summon variant arrives with plan U8. */
export interface ZoneSpawnRequest {
  kind: 'zone';
  owner: SpawnOwner;
  cardId: string;
  source: number;
  x: number; y: number;
  radius: number;
  damage: number;
  tickInterval: number;
  duration: number;
  arc?: number;
  aimX?: number; aimY?: number;
  blockCount?: number;
  slow?: number; slowFor?: number;
  goldPerHit?: number;
  shieldBreakThreshold?: number;
}

export type SpawnRequest = ZoneSpawnRequest;

/** Queues one spawn request; nothing lands until materializeSpawns runs in Phase 1. */
export function enqueueSpawn(run: Run, request: SpawnRequest): void {
  (run.pendingSpawns ??= []).push(request);
}

/** Phase 1: lands every queued request, then enforces the persistent-zone cap. */
export function materializeSpawns(run: Run): void {
  const queue = run.pendingSpawns ?? [];
  if (queue.length > 0) {
    for (const req of queue) {
      if (req.kind !== 'zone') continue;
      const zone: ActiveZone = {
        id: run.nextZoneId = (run.nextZoneId ?? 0) + 1,
        cardId: req.cardId,
        source: req.source,
        x: req.x, y: req.y,
        radius: req.radius,
        damage: req.damage,
        tickInterval: req.tickInterval,
        // A fan pulses count times across its duration (first pulse after one interval);
        // other zones tick immediately on landing, then every tickInterval (plan KTD3, AS4).
        tickLeft: req.arc !== undefined ? req.tickInterval : 0,
        timeLeft: req.duration,
        blockLeft: req.blockCount,
        slow: req.slow, slowFor: req.slowFor,
        goldPerHit: req.goldPerHit,
        shieldBreakThreshold: req.shieldBreakThreshold,
        arc: req.arc, aimX: req.aimX, aimY: req.aimY,
        fromEnemy: req.owner === 'hero' ? undefined : true,
      };
      run.zones.push(zone);
    }
    queue.length = 0;
  }
  // Over the cap, evict the hero zone with the least time left; hostile zones stay.
  const max = run.zoneTuning?.maxTotal;
  if (max !== undefined) {
    while (run.zones.length > max) {
      let idx = -1, least = Infinity;
      for (let i = 0; i < run.zones.length; i++) {
        const z = run.zones[i]!;
        if (z.fromEnemy) continue;
        if (z.timeLeft < least) { least = z.timeLeft; idx = i; }
      }
      if (idx < 0) break;
      run.zones.splice(idx, 1);
    }
  }
}