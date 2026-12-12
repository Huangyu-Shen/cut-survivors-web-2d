// Blades in flight. A card's shot becomes a bullet that travels, hits what it touches, and
// is used up by its range or by the enemies it passes through (pierce). Area and melee shots
// (speed 0) hit everything inside their radius at once. Enemies are found through a grid so a
// crowd of a thousand costs little (plan KTD1/U4).
import { makeGrid, type Grid } from '../../core';
import type { BulletTuning } from '../../content';
import type { HitEffects, Shot } from '../cards';
import type { EnemyInstance, EnemyRuntime } from '../enemies/runtime';
import type { Run } from '../world/run';
import { enqueueSpawn } from './spawns';
import { EVT_BURST } from './events';
import { applyHitEffects, hasHitEffects } from './hit';
import { damageEnemy } from './routing';

/** The burst a flying shot leaves where it ends; the burn zone lands next step (U17). */
export interface ShotBurst {
  radius: number;
  damage: number;
  burn?: { damage: number; duration: number; tick: number };
}

/** One blade in the air. */
export interface Bullet {
  x: number; y: number;
  dx: number; dy: number;
  speed: number;
  /** Distance it may still fly. */
  left: number;
  damage: number;
  /** Enemies it may still pass through. */
  pierce: number;
  homing: boolean;
  source: number;
  /** The card that fired it, for the burn zone it may leave behind. */
  cardId?: string;
  crit?: boolean;
  /** Blade width; half of it widens the hit reach (w_lightbeam, plan U3). */
  width?: number;
  /** Extra share of enemy armour this blade ignores (w_piercethrow, plan U3). */
  armorPen?: number;
  /** Enemies already hit, so one blade never hits the same enemy twice. */
  hit: Set<EnemyInstance>;
  /** Turns back for home at the end of the flight instead of vanishing (w_boomerang). */
  returning?: boolean;
  /** True once the blade has turned for home. */
  homeward?: boolean;
  /** The outbound pierce budget, restored when the blade turns. */
  pierceMax?: number;
  /** Share of the damage dealt while flying home (w_boomerang). */
  returnScale?: number;
  /** Seconds spent flying home, for the timeout fallback. */
  homeTime?: number;
  /** Burst on ending, with an optional burn zone (w_fireball). */
  burst?: ShotBurst;
  /** What each hit does besides damage; absent for a plain blade. */
  effects?: HitEffects;
  /** Bounces still owed, and how far the next enemy may be (affix 弹射). */
  bounceLeft?: number;
  bounceRange?: number;
  /** The first hit splits off smaller blades (affix 分裂); `depth` is how many more times the children may split. */
  split?: { count: number; scale: number; depth: number; spread: number; range: number };
  /** True once this blade has split. */
  splitDone?: boolean;
  /** Every hit also bursts for this much inside the radius (affix 命中爆炸). */
  hitBurst?: { radius: number; damage: number };
  /** Set when a bounce found nobody to go to; swept out after the hit loop. */
  spent?: boolean;
}

/** The enemies of this step in a grid around the hero, with their array positions as ids. */
export interface Field {
  grid: Grid;
  near: Int32Array;
  /** Where the grid's origin sits in the world, so far enemies still land inside it. */
  ox: number; oy: number;
}

const GRID_SIZE = 4096, GRID_CELL = 64, GRID_CAPACITY = 8192;

/** The scratch space combat reuses every step. */
export function makeField(): Field {
  return { grid: makeGrid(GRID_SIZE, GRID_SIZE, GRID_CELL, GRID_CAPACITY), near: new Int32Array(512), ox: 0, oy: 0 };
}

/** Rebuilds the grid from the crowd, centred on (cx, cy). */
export function fillField(field: Field, runtime: EnemyRuntime, cx: number, cy: number): void {
  field.ox = cx - GRID_SIZE / 2;
  field.oy = cy - GRID_SIZE / 2;
  field.grid.clear();
  const list = runtime.enemies, n = Math.min(list.length, GRID_CAPACITY);
  for (let i = 0; i < n; i++) field.grid.insert(i, list[i]!.x - field.ox, list[i]!.y - field.oy);
}

/** The hit effects a flying shot hands to its bullet; undefined for a plain blade. */
function effectsOf(shot: Shot): HitEffects | undefined {
  const fx: HitEffects = {
    push: shot.push, slow: shot.slow, slowFor: shot.slowFor, shield: shot.shield, shieldCap: shot.shieldCap,
    mark: shot.mark, goldPerHit: shot.goldPerHit, purse: shot.purse,
  };
  return hasHitEffects(fx) ? fx : undefined;
}

/** Turns this step's card shots into bullets, and resolves area/melee shots at once. */
export function launch(run: Run, field: Field, shots: readonly Shot[]): void {
  const list = run.enemies.enemies;
  for (const shot of shots) {
    if (shot.speed === 0 && (shot.range > 0 || shot.targets !== undefined)) {
      // A directed area shot settles exactly its targets (summon melee/charge, plan U11);
      // every other area shot collects the living enemies inside the radius.
      const hits: EnemyInstance[] = [];
      if (shot.targets !== undefined) {
        for (const e of shot.targets) if (e.hp > 0) hits.push(e);
      } else {
        const n = field.grid.query(shot.x - field.ox, shot.y - field.oy, shot.range, field.near);
        // Collect the living enemies inside the radius, and inside the fan when the shot has an arc.
        for (let k = 0; k < n; k++) {
          const e = list[field.near[k]!];
          if (!e || e.hp <= 0) continue;
          if (shot.arc !== undefined) {
            const dx = e.x - shot.x, dy = e.y - shot.y, d = Math.hypot(dx, dy);
            // An enemy standing on the centre is always inside the fan.
            if (d > 0) {
              const cos = (dx * shot.dx + dy * shot.dy) / d;
              if (Math.acos(Math.max(-1, Math.min(1, cos))) > shot.arc / 2) continue;
            }
          }
          hits.push(e);
        }
      }
      // Erase clears enemy bullets inside the radius, at most clearMax of them; this is
      // independent of the enemy damage below, so a melee-only wave with zero bullets still hurts (plan U7, AE3).
      if (shot.clearMax !== undefined) {
        const r2 = shot.range * shot.range;
        let cleared = 0;
        run.enemyShots = run.enemyShots.filter(s => {
          if (cleared >= shot.clearMax!) return true;
          const dx = s.x - shot.x, dy = s.y - shot.y;
          if (dx * dx + dy * dy <= r2) { cleared += 1; return false; }
          return true;
        });
      }
      if (shot.goldPct !== undefined) {
        // Debt blade: a whiff spends nothing; a hit scales with the gold held before the swing (AE1).
        if (hits.length === 0) continue;
        const goldBefore = run.gold;
        const bonus = goldBefore * shot.goldPct;
        for (const e of hits) {
          if (shot.damage > 0) damageEnemy(run, e, shot.damage, shot.source, 0, shot.crit);
          if (bonus > 0) damageEnemy(run, e, bonus, shot.source);
        }
        run.gold -= Math.min(shot.goldCost ?? 0, goldBefore);
      } else {
        for (const e of hits) damageEnemy(run, e, shot.damage, shot.source, 0, shot.crit);
      }
      applyHitEffects(run, hits, shot, shot.x, shot.y, shot.source);
    } else {
      run.bullets.push({
        x: shot.x, y: shot.y, dx: shot.dx, dy: shot.dy, speed: shot.speed, left: shot.range > 0 ? shot.range : 0,
        damage: shot.damage, pierce: Math.max(1, shot.pierce), homing: shot.homing, source: shot.source, cardId: shot.cardId, crit: shot.crit,
        width: shot.width, armorPen: shot.armorPen, hit: new Set(),
        returning: shot.returning === true, pierceMax: Math.max(1, shot.pierce), returnScale: shot.returnDamageScale,
        burst: shot.burst, effects: effectsOf(shot),
        bounceLeft: shot.bounce?.count, bounceRange: shot.bounce?.range,
        split: shot.split, hitBurst: shot.hitBurst,
      });
    }
  }
}

/** The nearest living enemy within reach that this bullet has not hit. */
function seek(b: Bullet, list: readonly EnemyInstance[], field: Field, reach: number): EnemyInstance | null {
  const n = field.grid.query(b.x - field.ox, b.y - field.oy, reach, field.near);
  let best: EnemyInstance | null = null, bestD = Infinity;
  for (let k = 0; k < n; k++) {
    const e = list[field.near[k]!];
    if (!e || e.hp <= 0 || b.hit.has(e)) continue;
    const d = (e.x - b.x) ** 2 + (e.y - b.y) ** 2;
    if (d < bestD) { bestD = d; best = e; }
  }
  return best;
}

/** A burst owed by an ended shot; resolved after the hit loop, never inside the grid walk. */
interface PendingBurst { x: number; y: number; source: number; cardId?: string; burst: ShotBurst }

/**
 * Applies one ended shot's burst: everything inside the radius takes the burst
 * damage, the burn zone is queued for the next spawn phase, and the render gets
 * one event carrying the real radius. The grid query runs here, after the hit
 * loop has finished reading the shared buffer (plan BF21).
 */
function settleBurst(run: Run, field: Field, owed: PendingBurst): void {
  const list = run.enemies.enemies;
  const n = field.grid.query(owed.x - field.ox, owed.y - field.oy, owed.burst.radius, field.near);
  for (let k = 0; k < n; k++) {
    const e = list[field.near[k]!];
    if (!e || e.hp <= 0) continue;
    damageEnemy(run, e, owed.burst.damage, owed.source);
  }
  if (owed.burst.burn) {
    enqueueSpawn(run, {
      kind: 'zone', owner: 'hero', cardId: owed.cardId ?? '', source: owed.source,
      x: owed.x, y: owed.y, radius: owed.burst.radius,
      damage: owed.burst.burn.damage, tickInterval: owed.burst.burn.tick, duration: owed.burst.burn.duration,
    });
  }
  run.events.push(EVT_BURST, owed.x, owed.y, owed.burst.radius);
}

/** Flies every bullet one step and applies its hits. */
export function stepBullets(run: Run, field: Field, tuning: BulletTuning, dt: number): void {
  const list = run.enemies.enemies, bullets = run.bullets;
  const reachPad = run.combat?.bulletReachPad ?? 0;
  const hero = run.player;
  const owed: PendingBurst[] = [];
  const splitting: Bullet[] = [];
  const bouncing: Bullet[] = [];
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i]!;
    if (b.homeward) {
      // The way home always steers at the hero's current spot, so walking away
      // still brings it back; the timeout removes one that cannot catch up.
      const dx = hero.x - b.x, dy = hero.y - b.y, d = Math.hypot(dx, dy) || 1;
      b.dx = dx / d; b.dy = dy / d;
      b.homeTime = (b.homeTime ?? 0) + dt;
    } else if (b.homing) {
      const target = seek(b, list, field, tuning.homingReach);
      if (target) {
        const want = Math.atan2(target.y - b.y, target.x - b.x), now = Math.atan2(b.dy, b.dx);
        let turn = want - now;
        while (turn > Math.PI) turn -= Math.PI * 2;
        while (turn < -Math.PI) turn += Math.PI * 2;
        const a = now + Math.max(-tuning.turnRate * dt, Math.min(tuning.turnRate * dt, turn));
        b.dx = Math.cos(a); b.dy = Math.sin(a);
      }
    }
    const move = b.speed * dt;
    b.x += b.dx * move; b.y += b.dy * move;
    if (!b.homeward) b.left -= move;
    // A wide blade reaches half its width beyond the centre line (w_lightbeam, plan U3).
    const half = b.width ? b.width / 2 : tuning.radius;
    const n = field.grid.query(b.x - field.ox, b.y - field.oy, Math.max(tuning.radius, half) + reachPad, field.near);
    for (let k = 0; k < n && b.pierce > 0; k++) {
      const e = list[field.near[k]!];
      if (!e || e.hp <= 0 || b.hit.has(e)) continue;
      const reach = e.radius + half;
      if ((e.x - b.x) ** 2 + (e.y - b.y) ** 2 > reach * reach) continue;
      b.hit.add(e);
      // A returning blade cuts softer on the way home unless its row says otherwise.
      const damage = b.homeward ? b.damage * (b.returnScale ?? 1) : b.damage;
      damageEnemy(run, e, damage, b.source, b.armorPen ?? 0, b.crit);
      if (b.effects) applyHitEffects(run, [e], b.effects, b.x, b.y, b.source);
      // Both follow-ups wait: the burst is settled and the children land after the hit loop,
      // never while the grid walk is still reading the shared buffer.
      if (b.hitBurst) owed.push({ x: e.x, y: e.y, source: b.source, cardId: b.cardId, burst: { radius: b.hitBurst.radius, damage: b.hitBurst.damage } });
      if (b.split && !b.splitDone) { b.splitDone = true; splitting.push(b); }
      b.pierce -= 1;
    }
    // Outbound range or pierce running out turns a returning blade for home; it
    // clears its hit list and gets its pierce budget back for the return pass.
    if (b.returning === true && b.homeward !== true && (b.pierce <= 0 || b.left <= 0)) {
      b.homeward = true;
      b.homeTime = 0;
      b.hit.clear();
      b.pierce = b.pierceMax ?? 1;
      b.left = 0;
      continue;
    }
    // A bouncing blade that ran out of pierce looks for its next enemy instead of ending.
    if ((b.bounceLeft ?? 0) > 0 && b.pierce <= 0 && b.homeward !== true) { bouncing.push(b); continue; }
    const done = b.homeward === true
      ? Math.hypot(hero.x - b.x, hero.y - b.y) <= tuning.returnRadius || (b.homeTime ?? 0) >= tuning.returnMaxSeconds
      : b.pierce <= 0 || b.left <= 0;
    if (!done) continue;
    if (b.burst) owed.push({ x: b.x, y: b.y, source: b.source, cardId: b.cardId, burst: b.burst });
    bullets[i] = bullets[bullets.length - 1]!;
    bullets.pop();
  }
  for (const b of bouncing) {
    settleBounce(run, field, b);
    // A blade that found nothing to bounce to ends here, so it owes its end burst like any other ending.
    if (b.spent === true && b.burst) owed.push({ x: b.x, y: b.y, source: b.source, cardId: b.cardId, burst: b.burst });
  }
  if (bouncing.length > 0) sweepSpent(bullets);
  for (const b of splitting) splitBullet(run, b, tuning);
  for (const burst of owed) settleBurst(run, field, burst);
}

/** Sends a bouncing blade at the nearest enemy it has not hit; with none in reach it is spent. */
function settleBounce(run: Run, field: Field, b: Bullet): void {
  const target = seek(b, run.enemies.enemies, field, b.bounceRange ?? 0);
  if (!target) { b.spent = true; return; }
  const dx = target.x - b.x, dy = target.y - b.y, d = Math.hypot(dx, dy) || 1;
  b.dx = dx / d; b.dy = dy / d;
  b.bounceLeft = (b.bounceLeft ?? 0) - 1;
  b.pierce = 1;
  b.left = Math.max(b.left, d + (b.bounceRange ?? 0));
}

/** Removes the blades a bounce found nothing for. */
function sweepSpent(bullets: Bullet[]): void {
  for (let i = bullets.length - 1; i >= 0; i--) {
    if (!bullets[i]!.spent) continue;
    bullets[i] = bullets[bullets.length - 1]!;
    bullets.pop();
  }
}

/** Queues the smaller blades a split owes; they appear next step (plan KTD5). */
function splitBullet(run: Run, b: Bullet, tuning: BulletTuning): void {
  const split = b.split!;
  const depth = Math.min(split.depth, tuning.splitDepthCap);
  const base = Math.atan2(b.dy, b.dx);
  for (let i = 0; i < split.count; i++) {
    const angle = split.count > 1 ? base + (i / (split.count - 1) - 0.5) * split.spread : base;
    const child: Bullet = {
      x: b.x, y: b.y, dx: Math.cos(angle), dy: Math.sin(angle), speed: b.speed, left: split.range,
      damage: b.damage * split.scale, pierce: 1, homing: false, source: b.source, cardId: b.cardId, crit: b.crit,
      armorPen: b.armorPen, hit: new Set(b.hit), effects: b.effects,
      split: depth > 1 ? { ...split, depth: depth - 1 } : undefined,
    };
    enqueueSpawn(run, { kind: 'bullet', owner: 'hero', bullet: child });
  }
}
