// One shared dash primitive (KTD11): a warned corridor, then the caster body really moves
// along it, damaging the hero at most once on the way out. Re-used by cut dashes, elites,
// and (M2) BOSS-specific charges.
import type { EnemyInstance } from '../enemies/runtime';
import { queueHeroHit } from '../combat/hero';
import { segmentDistance } from '../combat/hazard';
import type { Run } from '../world/run';
import type { CutCast } from './cutmoves';

/** A live dash owned by a cast. Position is written only by this module. */
export interface BossDash {
  castId: string;
  casterId: number;
  body: EnemyInstance;
  startX: number;
  startY: number;
  dirX: number;
  dirY: number;
  distance: number;
  speed: number;
  halfWidth: number;
  damage: number;
  travelled: number;
  hasHit: boolean;
  /** Dash segments still to come after this one (s_hopper = 2). */
  segmentsLeft: number;
  /** Seconds the next segment's warning shows. */
  warning: number;
  /** Compiled cut for re-warning; absent for BOSS/elite own dashes. */
  cast?: CutCast;
}

/** A segment that finished and must re-warn before the next one starts. */
export interface DashRewarn {
  castId: string;
  casterId: number;
  body: EnemyInstance;
  cast?: CutCast;
  dashLeft: number;
  warning: number;
}

export interface DashSpec {
  castId: string;
  casterId: number;
  body: EnemyInstance;
  dirX: number;
  dirY: number;
  distance: number;
  speed: number;
  halfWidth: number;
  damage: number;
  segments: number;
  warning: number;
  cast?: CutCast;
}

/** Starts a warned dash; the call lands after the warning, never before. */
export function startDash(run: Run, spec: DashSpec): void {
  const body = spec.body;
  body.dashing = true;
  const len = Math.hypot(spec.dirX, spec.dirY);
  const dirX = len > 1e-9 ? spec.dirX / len : 1;
  const dirY = len > 1e-9 ? spec.dirY / len : 0;
  (run.boss.dashes ??= []).push({
    castId: spec.castId,
    casterId: spec.casterId,
    body,
    startX: body.x,
    startY: body.y,
    dirX, dirY,
    distance: Math.max(0, spec.distance),
    speed: Math.max(0, spec.speed),
    halfWidth: Math.max(0, spec.halfWidth),
    damage: Math.max(0, spec.damage),
    travelled: 0,
    hasHit: false,
    segmentsLeft: Math.max(1, Math.floor(spec.segments)),
    warning: Math.max(0, spec.warning),
    cast: spec.cast,
  });
}

/** Move phase: advances every live dash and settles its one outbound hit. */
export function stepDashes(run: Run, dt: number): void {
  const list = run.boss.dashes;
  if (!list || list.length === 0) return;
  const heroRadius = run.combat?.heroRadius ?? 0;
  for (let i = list.length - 1; i >= 0; i--) {
    const d = list[i]!;
    if (d.body.hp <= 0) {
      d.body.dashing = false;
      list[i] = list[list.length - 1]!;
      list.pop();
      continue;
    }
    const prevX = d.body.x, prevY = d.body.y;
    const step = Math.min(d.speed * dt, Math.max(0, d.distance - d.travelled));
    d.body.x += d.dirX * step;
    d.body.y += d.dirY * step;
    d.travelled += step;
    if (!d.hasHit && d.damage > 0) {
      // The body edge is part of the hitbox: a wide caster hits exactly inside its warned
      // corridor (KTD11), never only along the narrower schematic line.
      const reach = Math.max(d.halfWidth, d.body.radius) + heroRadius;
      if (segmentDistance(run.player.x, run.player.y, prevX, prevY, d.body.x, d.body.y) <= reach) {
        d.hasHit = true;
        queueHeroHit(run, d.damage, 'boss_dash', 0, d.castId);
      }
    }
    if (d.travelled >= d.distance - 1e-9) {
      d.body.dashing = false;
      if (d.segmentsLeft > 1 && d.cast) {
        (run.boss.dashRewarns ??= []).push({
          castId: d.castId, casterId: d.casterId, body: d.body,
          cast: d.cast, dashLeft: d.segmentsLeft - 1, warning: d.warning,
        });
      }
      list[i] = list[list.length - 1]!;
      list.pop();
    }
  }
}

/** Cleanup: drops every dash owned by a dead caster and re-enables its body. */
export function clearDashes(run: Run, casterId?: number): void {
  const list = run.boss.dashes;
  if (!list) return;
  if (casterId === undefined) {
    for (const d of list) d.body.dashing = false;
    list.length = 0;
    return;
  }
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i]!.casterId !== casterId) continue;
    list[i]!.body.dashing = false;
    list[i] = list[list.length - 1]!;
    list.pop();
  }
}
