// One shared dash primitive (KTD11): a warned corridor, then the caster body really moves
// along it, damaging the hero at most once on the way out. Re-used by cut dashes, elites,
// and (M2) BOSS-specific charges.
import type { EnemyInstance } from '../enemies/runtime';
import { queueHeroHit } from '../combat/hero';
import { segmentDistance } from '../combat/hazard';
import type { Run } from '../world/run';
import type { CutCast } from './cutmoves';
import type { BossMove } from './boss1';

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
  /** Seconds to stand still at the far end before returning (M2 rebound charge). */
  pause: number;
  pauseLeft: number;
  /** Speed of the return leg; 0 means the dash finishes at the far end. */
  returnSpeed: number;
  phase: 'out' | 'pause' | 'back';
  /** Compiled cut for re-warning; absent for BOSS/elite own dashes. */
  cast?: CutCast;
  /** A multi-segment own move re-warns from this. */
  move?: BossMove;
}

/** A segment that finished and must re-warn before the next one starts. */
export interface DashRewarn {
  castId: string;
  casterId: number;
  body: EnemyInstance;
  cast?: CutCast;
  move?: BossMove;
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
  /** Seconds to stand at the far end before returning (0 = finish there). */
  pause?: number;
  /** Return speed back to the start; 0 = no return leg. */
  returnSpeed?: number;
  cast?: CutCast;
  move?: BossMove;
}

/** True while any dash lifecycle owns this caster's body: a charge warning locking it in
 *  place, an outbound/pause/return dash, or a multi-segment dash waiting to re-warn.
 *  One body may only ever run one of these at a time (M2 review B2). */
export function casterDashBusy(run: Run, casterId: number): boolean {
  if (run.boss.dashes?.some(d => d.casterId === casterId)) return true;
  if (run.boss.dashRewarns?.some(d => d.casterId === casterId)) return true;
  // A rotating beam is anchored on the body, so it stands still until the sweep ends.
  if (run.boss.actives?.some(a => a.kind === 'beam' && a.casterId === casterId)) return true;
  // An elite's cut dash owns its body from the warning on: the corridor was drawn from
  // the frozen origin, so any chase would move the real hitbox off the line (KTD11).
  if (run.enemies.eliteWarnings.some(w => w.casterId === casterId && w.move.cast?.action.kind === 'dash')) return true;
  return run.boss.warnings.some(w => w.casterId === casterId && w.lockCaster === true);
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
    pause: Math.max(0, spec.pause ?? 0),
    pauseLeft: 0,
    returnSpeed: Math.max(0, spec.returnSpeed ?? 0),
    phase: 'out',
    cast: spec.cast,
    move: spec.move,
  });
}

/** Move phase: advances every live dash and settles its one outbound hit. */
export function stepDashes(run: Run, dt: number): void {
  const list = run.boss.dashes;
  if (!list || list.length === 0) return;
  const heroRadius = run.combat?.heroRadius ?? 0;
  const finish = (d: BossDash, i: number): void => {
    d.body.dashing = false;
    if (d.segmentsLeft > 1 && (d.cast || d.move)) {
      (run.boss.dashRewarns ??= []).push({
        castId: d.castId, casterId: d.casterId, body: d.body,
        cast: d.cast, move: d.move, dashLeft: d.segmentsLeft - 1, warning: d.warning,
      });
    }
    list[i] = list[list.length - 1]!;
    list.pop();
  };
  for (let i = list.length - 1; i >= 0; i--) {
    const d = list[i]!;
    if (d.body.hp <= 0) {
      d.body.dashing = false;
      list[i] = list[list.length - 1]!;
      list.pop();
      continue;
    }
    if (d.phase === 'pause') {
      d.pauseLeft -= dt;
      if (d.pauseLeft > 1e-9) continue;
      if (d.returnSpeed > 0) { d.phase = 'back'; continue; }
      finish(d, i);
      continue;
    }
    if (d.phase === 'back') {
      // The return leg never deals charge damage; it only carries the body home.
      const step = Math.min(d.returnSpeed * dt, Math.max(0, d.travelled));
      d.travelled -= step;
      d.body.x -= d.dirX * step;
      d.body.y -= d.dirY * step;
      if (d.travelled <= 1e-9) {
        d.body.x = d.startX; d.body.y = d.startY;
        finish(d, i);
      }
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
      if (d.pause > 0) { d.phase = 'pause'; d.pauseLeft = d.pause; continue; }
      if (d.returnSpeed > 0) { d.phase = 'back'; continue; }
      finish(d, i);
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
