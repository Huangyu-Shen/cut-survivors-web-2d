// What each kind of enemy does every step: chase, shoot after a wind-up, rush along a locked
// line, shield its neighbours, light a fuse. Every number comes from the enemy's data row, and
// every attack shows a wind-up (>= MIN_WARNING for the heavy ones) the player can read from
// `phase` and `windup`. Design: docs/brainstorms/not-old-not-new/encounters-characters-2026-12-06.md §2.
import type { EnemyDef } from '../../content';
import { currentLayer, type Run } from '../world/run';
import { queueHeroHit, resolveHeroStepHit } from '../combat/hero';
import { fillField } from '../combat/bullets';
import { blockEnemyShot } from '../combat/zones';
import { queueSummonHit } from '../summons/damage';
import { casterDashBusy } from '../boss/dash';
import { focusOf } from '../summons/focus';
import { isAttachment, type EnemyInstance } from './runtime';

/** A shot an enemy fired, flying until it hits the hero or runs out of range. */
export interface EnemyShot {
  x: number; y: number;
  dx: number; dy: number;
  speed: number;
  /** Distance it may still fly. */
  left: number;
  radius: number;
  damage: number;
  /** The cast that fired it, so caster death can purge it (KTD10). */
  castId?: string;
  /** The caster entity that fired it (KTD10). */
  casterId?: number;
  /** True only for sealed-cut projectiles and their attachments (shared 40-shot budget). */
  fromCut?: boolean;
}

/** A shot request queued this step and landed in the next Spawn phase (KTD10). */
export interface EnemyShotRequest {
  x: number; y: number;
  dx: number; dy: number;
  speed: number;
  range: number;
  radius: number;
  damage: number;
  castId?: string;
  casterId?: number;
  /** True only for sealed-cut projectiles and their attachments (shared 40-shot budget). */
  fromCut?: boolean;
}

/** Queues an enemy shot; cut projectiles use this so every new entity lands next Spawn. */
export function enqueueEnemyShot(run: Run, request: EnemyShotRequest): void {
  (run.pendingEnemyShots ??= []).push(request);
}

/** Spawn phase: turns queued requests into live shots, obeying the cut and layer caps. */
export function materializeEnemyShots(run: Run): void {
  const queue = run.pendingEnemyShots;
  if (!queue || queue.length === 0) return;
  const layer = currentLayer(run);
  const cutCaps = run.boss.tuning?.caps;
  let cutLive = run.enemyShots.reduce((n, s) => n + (s.fromCut === true ? 1 : 0), 0);
  for (const req of queue) {
    if (run.enemyShots.length >= (layer.maxEnemyShots ?? Infinity)) break;
    const isCut = req.fromCut === true;
    if (isCut && cutCaps && cutLive >= cutCaps.shotsOnScreen) continue;
    run.enemyShots.push({
      x: req.x, y: req.y, dx: req.dx, dy: req.dy, speed: req.speed,
      left: req.range, radius: req.radius, damage: req.damage,
      castId: req.castId, casterId: req.casterId, fromCut: req.fromCut,
    });
    if (isCut) cutLive += 1;
  }
  queue.length = 0;
}

const defsOf = new WeakMap<readonly EnemyDef[], Map<string, EnemyDef>>();
function defFor(run: Run, kind: string): EnemyDef | undefined {
  let map = defsOf.get(run.enemyDefs);
  if (!map) { map = new Map(run.enemyDefs.map(d => [d.id, d])); defsOf.set(run.enemyDefs, map); }
  return map.get(kind);
}

function walk(e: EnemyInstance, dx: number, dy: number, d: number, speed: number, dt: number): void {
  if (d > 0.01) { e.x += (dx / d) * speed * dt; e.y += (dy / d) * speed * dt; }
}

function stepOne(run: Run, e: EnemyInstance, def: EnemyDef | undefined, speed: number, dt: number): void {
  const { player } = run;
  const heroRadius = run.combat?.heroRadius ?? 0;
  const retreatFactor = run.ai?.rangedRetreatFactor ?? 1;
  const triggerFactor = run.ai?.rangedTriggerFactor ?? 1;
  // Summon taunt: a nearby friendly summon may replace the hero as target (plan U12/KTD8).
  const focus = focusOf(run, e);
  const dx = focus.x - e.x, dy = focus.y - e.y, d = Math.hypot(dx, dy);
  const onScreen = Math.abs(player.x - e.x) <= run.fieldW / 2 && Math.abs(player.y - e.y) <= run.fieldH / 2;
  switch (def?.ai) {
    case 'ranged': {
      const range = def.attackRange!;
      const maxShots = run.enemyDefs.length > 0 ? currentLayer(run).maxEnemyShots : undefined;
      if (e.phase === 'windup') {
        e.windup -= dt;
        if (e.windup <= 0) {
          e.phase = 'idle';
          e.chargeTimer = def.fireGap!;
          if (maxShots === undefined || run.enemyShots.length < maxShots) {
            run.enemyShots.push({ x: e.x, y: e.y, dx: dx / (d || 1), dy: dy / (d || 1), speed: def.shotSpeed!, left: def.shotRange!, radius: def.shotRadius!, damage: e.damage });
          }
        }
        return;
      }
      e.chargeTimer = Math.max(0, e.chargeTimer - dt);
      if (d > range) walk(e, dx, dy, d, speed, dt);
      else if (d < range * retreatFactor) walk(e, -dx, -dy, d, speed, dt);
      if (d <= range * triggerFactor && onScreen && e.chargeTimer <= 0) { e.phase = 'windup'; e.windup = def.windup!; }
      return;
    }
    case 'charge': {
      if (e.phase === 'windup') {
        e.windup -= dt;
        if (e.windup <= 0) { e.phase = 'dash'; e.chargeTimer = def.chargeDistance! / def.chargeSpeed!; }
        return;
      }
      if (e.phase === 'dash') {
        e.x += e.dirX! * def.chargeSpeed! * dt; e.y += e.dirY! * def.chargeSpeed! * dt;
        e.chargeTimer -= dt;
        if (e.chargeTimer <= 0) { e.phase = 'recover'; e.windup = def.chargeRecover!; }
        return;
      }
      if (e.phase === 'recover') {
        e.windup -= dt;
        if (e.windup <= 0) e.phase = 'idle';
        return;
      }
      walk(e, dx, dy, d, speed, dt);
      // The line is locked when the wind-up starts, so what is drawn is what then hits.
      // A summon standing exactly on the enemy centre has no direction; fall back to +x so
      // the dash never writes NaN into the enemy position (plan M2 review B4).
      if (d <= def.chargeTrigger! && onScreen) {
        e.phase = 'windup'; e.windup = def.chargeWindup!;
        e.dirX = d > 0 ? dx / d : 1;
        e.dirY = d > 0 ? dy / d : 0;
      }
      return;
    }
    case 'bomb': {
      if (e.phase === 'fuse') {
        e.windup -= dt;
        if (e.windup <= 0) {
          if (Math.hypot(player.x - e.x, player.y - e.y) <= def.blastRadius! + heroRadius) {
            queueHeroHit(run, e.damage, 'bomber', 0, e.kind);
          }
          e.hp = 0;
        }
        return;
      }
      walk(e, dx, dy, d, speed, dt);
      if (d <= def.fuseRange!) { e.phase = 'fuse'; e.windup = def.fuse!; }
      return;
    }
    default:
      walk(e, dx, dy, d, speed, dt);
  }
}

/** Resolves warden & elite_warden non-stacking damage reduction rings and updates movement. */
export function stepEnemiesMoveOnly(run: Run, dt: number): void {
  const list = run.enemies.enemies;
  // Wardens (normal & elite) shield allies inside their aura; strongest reduction wins cleanly (never stacks).
  for (const e of list) e.reduction = 0;
  for (const w of list) {
    if (w.hp <= 0) continue;
    const def = defFor(run, w.kind);
    if (w.elite === 'warden' && w.wardActive && def) {
      const rSq = (def.wardRadius ?? 0) ** 2;
      const red = def.wardReduction ?? 0;
      w.reduction = Math.max(w.reduction!, red);
      for (const e of list) {
        if (e !== w && !e.boss && !isAttachment(e) && (e.x - w.x) ** 2 + (e.y - w.y) ** 2 <= rSq) {
          e.reduction = Math.max(e.reduction!, red);
        }
      }
      continue;
    }
    if (def?.ai !== 'ward' || w.elite) continue;
    for (const e of list) {
      if (e !== w && !e.boss && !isAttachment(e) && (e.x - w.x) ** 2 + (e.y - w.y) ** 2 <= def.auraRadius! ** 2) {
        e.reduction = Math.max(e.reduction!, def.auraReduction!);
      }
    }
  }
  const aura = run.bonuses;
  for (const e of list) {
    if (e.elite) continue;
    // Fade the hit flash even while a warned dash pins the BOSS or its body is dashing,
    // so the highlight never sticks through a charge warning.
    e.flash = Math.max(0, e.flash - dt);
    // A warned dash locks the caster in place, so the corridor's origin is the real start (KTD11).
    if (e.boss && casterDashBusy(run, run.boss.casterId)) continue;
    if (isAttachment(e) || e.dashing) continue; // hostile hands own their body / attack path
    if (e.hp <= 0) continue; // wait for cleanupDead
    if (aura.slowAmount > 0) {
      const dx = e.x - run.player.x, dy = e.y - run.player.y;
      if (dx * dx + dy * dy <= aura.slowRadius * aura.slowRadius) {
        e.slowBy = Math.max(e.slowBy ?? 0, aura.slowAmount);
        e.slowLeft = Math.max(e.slowLeft ?? 0, dt);
      }
    }
    let speed = e.speed;
    if (e.slowLeft && e.slowLeft > 0) { e.slowLeft -= dt; speed *= 1 - (e.slowBy ?? 0); }
    stepOne(run, e, defFor(run, e.kind), speed, dt);
  }
  separateCrowd(run, dt);
  stepShots(run, dt);
}

/** Lightweight grid-backed overlap separation so dense crowds spread smoothly around the hero. */
function separateCrowd(run: Run, dt: number): void {
  const list = run.enemies.enemies;
  if (list.length < 2) return;
  fillField(run.field, run.enemies, run.player.x, run.player.y);
  const { grid, near, ox, oy } = run.field;
  for (let i = 0; i < list.length; i++) {
    const a = list[i]!;
    if (a.hp <= 0 || a.boss || a.elite || a.phase === 'dash' || isAttachment(a) || a.dashing) continue;
    const hit = grid.query(a.x - ox, a.y - oy, a.radius * 2, near);
    for (let k = 0; k < hit; k++) {
      const j = near[k]!;
      if (j <= i || j >= list.length) continue;
      const b = list[j]!;
      if (b.hp <= 0 || b.boss || b.elite || b.phase === 'dash' || isAttachment(b) || b.dashing) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const minSep = a.radius + b.radius;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minSep * minSep) continue;
      const d = Math.sqrt(d2);
      const push = d > 0.001
        ? Math.min((minSep - d) * 0.5, a.speed * dt, b.speed * dt)
        : Math.min(minSep * 0.5, a.speed * dt);
      const nx = d > 0.001 ? dx / d : 1;
      const ny = d > 0.001 ? dy / d : 0;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
    }
  }
}

/** Standalone helper for tests/callers outside stepRun: moves enemies and resolves queued hits immediately. */
export function stepEnemies(run: Run, dt: number): void {
  stepEnemiesMoveOnly(run, dt);
  resolveHeroStepHit(run);
}

function stepShots(run: Run, dt: number): void {
  const shots = run.enemyShots, p = run.player;
  const heroRadius = run.combat?.heroRadius ?? 0;
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i]!, move = s.speed * dt;
    s.x += s.dx * move; s.y += s.dy * move; s.left -= move;
    // A hero wall eats the shot before it can reach anything (plan U4, s_wall).
    if (blockEnemyShot(run, s)) { shots[i] = shots[shots.length - 1]!; shots.pop(); continue; }
    // A friendly summon in the way takes the shot instead of the hero (plan U12).
    if (run.summons.length > 0) {
      let eaten = false;
      for (const summon of run.summons) {
        if (summon.fromCut === true || summon.hp <= 0) continue;
        const reach = s.radius + summon.radius;
        if ((s.x - summon.x) ** 2 + (s.y - summon.y) ** 2 > reach * reach) continue;
        queueSummonHit(run, summon, s.damage);
        eaten = true;
        break;
      }
      if (eaten) { shots[i] = shots[shots.length - 1]!; shots.pop(); continue; }
    }
    const hit = (s.x - p.x) ** 2 + (s.y - p.y) ** 2 <= (s.radius + heroRadius) ** 2;
    // A cast's bullets belong to the BOSS or elite that fired them, not to the ranged crowd (KTD12).
    if (hit) queueHeroHit(run, s.damage, s.castId === undefined ? 'enemy_shot' : s.fromCut ? 'boss_cut' : 'boss_hazard', 0, s.castId);
    if (hit || s.left <= 0) { shots[i] = shots[shots.length - 1]!; shots.pop(); }
  }
}
