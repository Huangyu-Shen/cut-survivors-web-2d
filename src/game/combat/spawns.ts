// Spawn request queue (plan U4/KTD2). Cards and (later) BOSS behaviours never write
// run.zones / run.summons directly; they enqueue a request and materializeSpawns lands
// it in Phase 1, so the strict spawn → move → produce → consume → cleanup order holds
// and a new entity is only seen by behaviours on the next step. Serves R1, R9, R14.
// The owner folds to the frozen flags: hero leaves them unset, enemy/boss set fromEnemy / fromCut.
import type { ActiveZone, SummonInstance } from '../world/contracts';
import type { Run } from '../world/run';
import type { Bullet } from './bullets';

/** Who asked for the spawn; enemy and boss both land as hostile (Area B tells them apart). */
export type SpawnOwner = 'hero' | 'enemy' | 'boss';

/** A persistent ground zone request. */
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
  goldCap?: number;
  shieldBreakThreshold?: number;
  /** Cast that owns this zone (KTD10); absent for hero cards. */
  castId?: string;
  casterId?: number;
}

/** A summon unit request; `row` is the card-row snapshot the archetype keeps reading (plan U8). */
export interface SummonSpawnRequest {
  kind: 'summon';
  owner: SpawnOwner;
  cardId: string;
  source: number;
  x: number; y: number;
  facing: number;
  hp: number;
  radius: number;
  maxTime: number;
  damage: number;
  speed: number;
  armor: number;
  row: Readonly<Record<string, number>>;
  splitDone?: boolean;
  /** Hostile attachments: behaviour tag and its weapon numbers. */
  archetype?: 'melee' | 'ranged' | 'turret';
  fireRate?: number;
  range?: number;
  /** Cast that owns this attachment (KTD10); absent for hero summons. */
  castId?: string;
  casterId?: number;
  /** Part of a BOSS's own move: outside the cut budget, aimed at first. */
  ownMove?: boolean;
}

/** A blade born mid-flight (a split); it joins the flight next step, within the blade caps. */
export interface BulletSpawnRequest {
  kind: 'bullet';
  owner: SpawnOwner;
  bullet: Bullet;
  /** Hostile-cast bookkeeping the shared queue filters on; a hero blade has none. */
  castId?: string;
  casterId?: number;
}

export type SpawnRequest = ZoneSpawnRequest | SummonSpawnRequest | BulletSpawnRequest;

/** Queues one spawn request; nothing lands until materializeSpawns runs in Phase 1. */
export function enqueueSpawn(run: Run, request: SpawnRequest): void {
  (run.pendingSpawns ??= []).push(request);
}

/** Evicts the hero zone with the least time left, never a hostile one; false when none is evictable. */
function evictShortestHeroZone(zones: ActiveZone[]): boolean {
  let idx = -1, least = Infinity;
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i]!;
    if (z.fromEnemy) continue;
    if (z.timeLeft < least) { least = z.timeLeft; idx = i; }
  }
  if (idx < 0) return false;
  zones.splice(idx, 1);
  return true;
}

/** True when `casterId` belongs to a living elite, whose lifetime cap applies. */
function isEliteCaster(run: Run, casterId: number | undefined): boolean {
  return casterId !== undefined
    && run.enemies.enemies.some(e => e.hp > 0 && e.elite !== undefined && e.casterId === casterId);
}

/** Lands a hostile cut attachment plus the one body the player can hit (KTD9). */
function materializeHostileSummon(run: Run, req: SummonSpawnRequest): void {
  const caps = run.boss.tuning?.caps;
  if (!caps) return;
  let sameCast = 0, total = 0;
  for (const s of run.summons) {
    if (!s.fromCut || s.ownMove) continue;
    total += 1;
    if (s.castId === req.castId) sameCast += 1;
  }
  if (!req.ownMove && (total >= caps.summonsOnScreen || sameCast >= caps.summonsPerCast)) return;
  // An elite's attachment outlives its 3.2s cast interval, so the per-cast cap alone
  // would stack two or three at once. One elite may keep only eliteMaxSummons alive (R13).
  if (isEliteCaster(run, req.casterId)) {
    const limit = run.cutTuning?.eliteMaxSummons;
    let owned = 0;
    for (const s of run.summons) if (s.fromCut && s.casterId === req.casterId) owned += 1;
    if (limit !== undefined && owned >= limit) return;
  }
  const id = (run.nextSummonId ?? 0) + 1;
  run.nextSummonId = id;
  const summon: SummonInstance = {
    id,
    kind: req.cardId,
    cardId: req.cardId,
    source: req.source,
    x: req.x, y: req.y,
    facing: req.facing,
    hp: req.hp, maxHp: req.hp,
    radius: req.radius,
    timeLeft: req.maxTime, maxTime: req.maxTime,
    cooldownLeft: 0,
    damage: req.damage,
    speed: req.speed,
    armor: req.armor,
    invulnLeft: 0,
    row: req.row,
    splitDone: req.splitDone,
    fromCut: true,
    ownMove: req.ownMove,
    castId: req.castId,
    casterId: req.casterId,
    archetype: req.archetype,
    fireRate: req.fireRate,
    range: req.range,
  };
  run.summons.push(summon);
  run.enemies.enemies.push({
    kind: req.cardId, x: req.x, y: req.y, hp: req.hp, maxHp: req.hp,
    radius: req.radius, speed: 0, damage: 0, armor: 0,
    flash: 0, windup: 0, chargeTimer: 0,
    proxyOf: id, immuneToExecute: true, priority: req.ownMove,
  });
}

/** Lands a hero summon request; hostile requests take the attachment path instead. */
function materializeSummon(run: Run, req: SummonSpawnRequest): void {
  if (req.owner !== 'hero') { materializeHostileSummon(run, req); return; }
  const tuning = run.summonTuning;
  if (!tuning) return;
  let heroTotal = 0;
  for (const s of run.summons) if (!s.fromCut) heroTotal += 1;
  if (heroTotal >= tuning.maxTotal) return;
  let same = 0;
  for (const s of run.summons) if (!s.fromCut && s.kind === req.cardId) same += 1;
  if (same >= tuning.maxPerKind) return;
  const id = (run.nextSummonId ?? 0) + 1;
  run.nextSummonId = id;
  const summon: SummonInstance = {
    id,
    kind: req.cardId,
    cardId: req.cardId,
    source: req.source,
    x: req.x, y: req.y,
    facing: req.facing,
    hp: req.hp, maxHp: req.hp,
    radius: req.radius,
    timeLeft: req.maxTime, maxTime: req.maxTime,
    cooldownLeft: 0,
    damage: req.damage,
    speed: req.speed,
    armor: req.armor,
    invulnLeft: 0,
    row: req.row,
    splitDone: req.splitDone,
    castId: req.castId,
    casterId: req.casterId,
  };
  run.summons.push(summon);
}

/** Phase 1: lands every queued request, then keeps the persistent-zone cap. */
export function materializeSpawns(run: Run): void {
  const queue = run.pendingSpawns ?? [];
  if (queue.length > 0) {
    let newBullets = 0;
    for (const req of queue) {
      if (req.kind === 'bullet') {
        const cap = run.bulletTuning;
        if (cap && (newBullets >= cap.maxNewPerStep || run.bullets.length >= cap.maxAlive)) continue;
        newBullets += 1;
        run.bullets.push(req.bullet);
        continue;
      }
      if (req.kind === 'summon') {
        materializeSummon(run, req);
        continue;
      }
      // Make room before the new zone lands, so a short-lived newcomer is never the one
      // evicted in the step it appears (M1 review hygiene). Hostile zones are never evicted.
      const max = run.zoneTuning?.maxTotal;
      if (max !== undefined) while (run.zones.length >= max) if (!evictShortestHeroZone(run.zones)) break;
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
        purse: req.goldCap === undefined ? undefined : { left: req.goldCap },
        shieldBreakThreshold: req.shieldBreakThreshold,
        arc: req.arc, aimX: req.aimX, aimY: req.aimY,
        fromEnemy: req.owner === 'hero' ? undefined : true,
        castId: req.castId,
        casterId: req.casterId,
      };
      run.zones.push(zone);
    }
    queue.length = 0;
  }
  // A tuning change or pre-existing over-cap state still settles to the cap.
  const max = run.zoneTuning?.maxTotal;
  if (max !== undefined) {
    while (run.zones.length > max) if (!evictShortestHeroZone(run.zones)) break;
  }
}