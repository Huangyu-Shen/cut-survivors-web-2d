// The flying attacks' paper trails (Area F plan U15): one fixed-size particle
// container, reused for every frame of the battle. A full pool drops its oldest
// particle instead of growing, so a 2000-enemy field never sees it allocate.
import { Particle, ParticleContainer, type Texture } from 'pixi.js';
import { TRAIL_TUNING, type AttackTrail } from '../../content';

const AWAY = -10000;
const TAU = Math.PI * 2;
/** Logical radius of the baked paper chip every trail particle shares. */
const DOT_SIZE = 12;

/** How one trail kind moves and fades; visual only, never a gameplay value. */
const KINDS: Readonly<Record<Exclude<AttackTrail, 'none'>, { rise: number; drift: number; size: number; spin: number }>> = {
  blade: { rise: 6, drift: 0.35, size: 1, spin: 3 },
  ember: { rise: 34, drift: 0.3, size: 0.95, spin: 5 },
  spark: { rise: 10, drift: 0.5, size: 0.62, spin: 9 },
  moon: { rise: 4, drift: 0.2, size: 0.8, spin: 6 },
  mist: { rise: 18, drift: 0.6, size: 1.15, spin: 1.5 },
};

export interface Trails {
  view: ParticleContainer;
  /** Hard ceiling, read from attack_looks.json. */
  readonly capacity: number;
  /** Adds one particle; the oldest is replaced once the pool is full. */
  emit(x: number, y: number, color: string, kind: AttackTrail, vx: number, vy: number): void;
  update(dt: number): void;
  /** Particles alive this frame, for stats() and the end-to-end checks. */
  count(): number;
}

/**
 * Builds the trail pool over a small white paper chip; every particle is tinted
 * with its card's paper at emit time. Particles are parked off screen at rest.
 */
export function makeTrails(texture: Texture): Trails {
  const capacity = TRAIL_TUNING.capacity;
  const view = new ParticleContainer({ dynamicProperties: { position: true, scale: true, rotation: true, color: true } });
  const particles = Array.from({ length: capacity }, () => new Particle({
    texture, x: AWAY, y: AWAY, anchorX: 0.5, anchorY: 0.5, scaleX: 1, scaleY: 1,
  }));
  view.addParticle(...particles);
  // Parallel motion state, so the renderer's particle objects stay untouched fields.
  const life = new Float32Array(capacity), maxLife = new Float32Array(capacity);
  const vx = new Float32Array(capacity), vy = new Float32Array(capacity), spin = new Float32Array(capacity);
  const size = new Float32Array(capacity), fall = new Float32Array(capacity), turned = new Float32Array(capacity);
  let cursor = 0, alive = 0;

  const park = (i: number): void => {
    particles[i]!.x = AWAY;
    particles[i]!.y = AWAY;
    life[i] = 0;
  };
  for (let i = 0; i < capacity; i++) park(i);

  return {
    view,
    capacity,
    emit(x, y, color, kind, bulletVx, bulletVy) {
      if (kind === 'none') return;
      const style = KINDS[kind];
      const i = cursor;
      cursor = (cursor + 1) % capacity;
      if (life[i]! <= 0) alive++;
      const p = particles[i]!;
      const angle = Math.random() * TAU;
      life[i] = maxLife[i] = TRAIL_TUNING.life;
      p.x = x;
      p.y = y;
      p.tint = color;
      p.alpha = 1;
      p.scaleX = p.scaleY = (TRAIL_TUNING.size * style.size) / DOT_SIZE;
      p.rotation = angle;
      turned[i] = angle;
      spin[i] = style.spin;
      size[i] = p.scaleX;
      // Trail sheds behind the flight, never in front of it.
      vx[i] = -bulletVx * TRAIL_TUNING.drift * style.drift + Math.cos(angle) * TRAIL_TUNING.drift * 24;
      vy[i] = -bulletVy * TRAIL_TUNING.drift * style.drift + Math.sin(angle) * TRAIL_TUNING.drift * 24 - style.rise * (TRAIL_TUNING.rise / 18);
      fall[i] = style.rise;
    },
    update(dt) {
      for (let i = 0; i < capacity; i++) {
        if (life[i]! <= 0) continue;
        life[i] = life[i]! - dt;
        if (life[i]! <= 0) { park(i); alive--; continue; }
        const k = 1 - life[i]! / maxLife[i]!;
        const p = particles[i]!;
        p.x += vx[i]! * dt;
        p.y += (vy[i]! - fall[i]! * k) * dt;
        turned[i] = turned[i]! + spin[i]! * dt;
        p.rotation = turned[i]!;
        p.scaleX = p.scaleY = size[i]! * (1 - k * TRAIL_TUNING.shrink);
        p.alpha = 1 - k;
      }
      view.update();
    },
    count: () => alive,
  };
}
