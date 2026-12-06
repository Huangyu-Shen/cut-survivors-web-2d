// Blades in flight. A card's shot becomes a bullet that travels, hits what it touches, and
// is used up by its range or by the enemies it passes through (pierce). Area and melee shots
// (speed 0) hit everything inside their radius at once. Enemies are found through a grid so a
// crowd of a thousand costs little (plan KTD1/U4).
import { makeGrid, type Grid } from '../../core';
import type { BulletTuning } from '../../content';
import type { Shot } from '../cards';
import type { EnemyInstance, EnemyRuntime } from '../enemies/runtime';
import type { Run } from '../world/run';
import { hurtEnemy } from './routing';
import { healFromDamage } from './hero';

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
  /** Enemies already hit, so one blade never hits the same enemy twice. */
  hit: Set<EnemyInstance>;
}

/** The enemies of this step in a grid around the hero, with their array positions as ids. */
export interface Field {
  grid: Grid;
  near: Int32Array;
  /** Where the grid's origin sits in the world, so far enemies still land inside it. */
  ox: number; oy: number;
}

const SIZE = 4096, CELL = 64, CAPACITY = 8192;

/** The scratch space combat reuses every step. */
export function makeField(): Field {
  return { grid: makeGrid(SIZE, SIZE, CELL, CAPACITY), near: new Int32Array(512), ox: 0, oy: 0 };
}

/** Rebuilds the grid from the crowd, centred on (cx, cy). */
export function fillField(field: Field, runtime: EnemyRuntime, cx: number, cy: number): void {
  field.ox = cx - SIZE / 2;
  field.oy = cy - SIZE / 2;
  field.grid.clear();
  const list = runtime.enemies, n = Math.min(list.length, CAPACITY);
  for (let i = 0; i < n; i++) field.grid.insert(i, list[i]!.x - field.ox, list[i]!.y - field.oy);
}

/** Largest enemy radius to look for around a bullet, so big ones are not missed. */
const REACH_PAD = 60;

/** Turns this step's card shots into bullets, and resolves area/melee shots at once. */
export function launch(run: Run, field: Field, shots: readonly Shot[]): void {
  const list = run.enemies.enemies;
  for (const shot of shots) {
    if (shot.speed === 0 && shot.range > 0) {
      const n = field.grid.query(shot.x - field.ox, shot.y - field.oy, shot.range, field.near);
      for (let k = 0; k < n; k++) {
        const e = list[field.near[k]!];
        if (!e || e.hp <= 0) continue;
        healFromDamage(run, hurtEnemy(e, shot.damage, run.bonuses.armorPen, run.bulletTuning?.armorPenCap));
        if (shot.slow) { e.slowBy = shot.slow; e.slowLeft = shot.slowFor ?? 1; }
        if (shot.push) {
          const dx = e.x - shot.x, dy = e.y - shot.y, d = Math.hypot(dx, dy) || 1;
          // A pull never carries an enemy past the centre, so it can be walked away from.
          const move = shot.push > 0 ? shot.push : -Math.min(-shot.push, d);
          e.x += (dx / d) * move; e.y += (dy / d) * move;
        }
      }
      if (shot.shield) run.player.shield = Math.max(run.player.shield, Math.min(run.player.shield + shot.shield, shot.shieldCap ?? Infinity));
    } else {
      run.bullets.push({
        x: shot.x, y: shot.y, dx: shot.dx, dy: shot.dy, speed: shot.speed, left: shot.range > 0 ? shot.range : 0,
        damage: shot.damage, pierce: Math.max(1, shot.pierce), homing: shot.homing, source: shot.source, hit: new Set(),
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

/** Flies every bullet one step and applies its hits. */
export function stepBullets(run: Run, field: Field, tuning: BulletTuning, dt: number): void {
  const list = run.enemies.enemies, bullets = run.bullets;
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i]!;
    if (b.homing) {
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
    b.x += b.dx * move; b.y += b.dy * move; b.left -= move;
    const n = field.grid.query(b.x - field.ox, b.y - field.oy, tuning.radius + REACH_PAD, field.near);
    for (let k = 0; k < n && b.pierce > 0; k++) {
      const e = list[field.near[k]!];
      if (!e || e.hp <= 0 || b.hit.has(e)) continue;
      const reach = e.radius + tuning.radius;
      if ((e.x - b.x) ** 2 + (e.y - b.y) ** 2 > reach * reach) continue;
      b.hit.add(e);
      healFromDamage(run, hurtEnemy(e, b.damage, run.bonuses.armorPen, tuning.armorPenCap));
      b.pierce -= 1;
    }
    if (b.pierce <= 0 || b.left <= 0) { bullets[i] = bullets[bullets.length - 1]!; bullets.pop(); }
  }
}
