// Per-enemy AI step: each behaviour reads a shared context and returns
// movement + actions for that tick. The EnemyState is mutable and stepEnemy
// advances it, so callers must pass the same reference every tick.
import type { EnemyDef } from '../../content';

/** One enemy's mutable state (the pool holds an array of these). */
export interface EnemyState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  def: EnemyDef;
  /** Semantics per ai:
   *   ranged   — >0 windup or shoot cooldown remaining; <=0 idle
   *   charge   — >0 windup or dash remaining; <=0 idle
   *   others   — unused (may stay 0)
   */
  timer: number;
  /** charge phase: idle → windup → dash → idle. */
  chargePhase?: 'idle' | 'windup' | 'dash';
  /** Dash direction captured at windup completion; stays until dash ends. */
  chargeDx?: number;
  chargeDy?: number;
  alive: boolean;
}

/** What the hero publishes for enemy AI to read. */
export interface HeroView {
  x: number;
  y: number;
  /** True if hero is on-screen; ranged enemies wait to shoot until then. */
  onScreen: boolean;
}

/** One behaviour request AI may emit this tick. */
export type EnemyAction =
  | { kind: 'shoot'; dx: number; dy: number; damage: number; source: string }
  | { kind: 'detonate'; damage: number; radius: number }
  | null;

/** Per-tick AI step: advances mutable enemy state, returns movement + optional action. */
export function stepEnemy(enemy: EnemyState, hero: HeroView, dt: number): {
  dx: number; dy: number; action: EnemyAction;
} {
  const ddx = hero.x - enemy.x;
  const ddy = hero.y - enemy.y;
  const d = Math.hypot(ddx, ddy) || 1;
  const nx = ddx / d;
  const ny = ddy / d;
  const speed = enemy.def.speed;

  switch (enemy.def.ai) {
    case 'chase':
      return { dx: nx * speed, dy: ny * speed, action: null };

    case 'ranged': {
      const range = enemy.def.attackRange ?? 320;
      if (d < range * 0.85) return { dx: -nx * speed, dy: -ny * speed, action: null };
      if (d > range * 1.15) return { dx: nx * speed, dy: ny * speed, action: null };
      if (!hero.onScreen) { enemy.timer = 0; return { dx: 0, dy: 0, action: null }; }
      if (enemy.timer <= 0) enemy.timer = enemy.def.windup ?? 0.45;
      enemy.timer -= dt;
      if (enemy.timer <= 0) {
        enemy.timer = (enemy.def.windup ?? 0.45) + 1.2;
        return { dx: 0, dy: 0, action: { kind: 'shoot', dx: nx, dy: ny, damage: enemy.def.damage, source: enemy.def.id } };
      }
      return { dx: 0, dy: 0, action: null };
    }

    case 'charge': {
      if (!enemy.chargePhase || enemy.chargePhase === 'idle') {
        enemy.chargePhase = 'windup';
        enemy.timer = enemy.def.chargeWindup ?? 0.6;
        return { dx: 0, dy: 0, action: null };
      }
      if (enemy.chargePhase === 'windup') {
        enemy.timer -= dt;
        if (enemy.timer <= 0) {
          enemy.chargePhase = 'dash';
          enemy.chargeDx = nx;
          enemy.chargeDy = ny;
          enemy.timer = 0.35; // dash duration
        }
        return { dx: 0, dy: 0, action: null };
      }
      // dash phase
      enemy.timer -= dt;
      if (enemy.timer <= 0) {
        enemy.chargePhase = 'idle';
        return { dx: 0, dy: 0, action: null };
      }
      const dashDx = enemy.chargeDx ?? nx;
      const dashDy = enemy.chargeDy ?? ny;
      const dashSpeed = enemy.def.chargeSpeed ?? 420;
      return { dx: dashDx * dashSpeed, dy: dashDy * dashSpeed, action: null };
    }

    case 'ward': {
      const aura = enemy.def.auraRadius ?? 180;
      if (d > aura * 0.7) return { dx: nx * speed, dy: ny * speed, action: null };
      return { dx: 0, dy: 0, action: null };
    }

    case 'bomb': {
      const detonate = enemy.def.detonateRange ?? 20;
      if (d <= detonate) {
        return { dx: 0, dy: 0, action: { kind: 'detonate', damage: enemy.def.damage, radius: enemy.def.blastRadius ?? 80 } };
      }
      return { dx: nx * speed, dy: ny * speed, action: null };
    }
  }
}
