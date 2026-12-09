// A number of particles of one size: unused ones wait off the screen, so
// nothing is added or removed during battle. The sheet can grow on demand
// (Area D plan KTD4), and only the particles used last frame are parked.
import { Particle, ParticleContainer, type Texture } from 'pixi.js';

const AWAY = -10000;

export interface Sheet {
  readonly view: ParticleContainer;
  readonly all: readonly Particle[];
  /** What the container was built to track per frame; the batch must never need rotation or colour. */
  readonly dynamic: Readonly<{ position: boolean; uvs: boolean; rotation: boolean; color: boolean; vertex: boolean }>;
  /** Particles this sheet placed this frame. */
  readonly count: number;
  /** Grows the sheet to hold at least n particles; it only ever grows. */
  ensure(n: number): void;
  /** Moves particle i off the screen. */
  park(i: number): void;
  /**
   * Ends a frame with n particles placed: everything from n to last frame's end
   * is parked, so a shrinking crowd never leaves stale paper behind.
   */
  parkFrom(n: number): void;
  /** Call after parking or placing anything not in the dynamic properties. */
  update(): void;
}

/**
 * count particles starting as texture, drawn at scale device pixels to a logical
 * pixel. turns says whether they also rotate and fade.
 */
export function sheet(count: number, texture: Texture, scale: number, turns = false): Sheet {
  const dynamic = { position: true, uvs: true, rotation: turns, color: turns, vertex: false };
  const view = new ParticleContainer({ dynamicProperties: dynamic });
  const all: Particle[] = [];
  let used = 0;
  function grow(to: number): void {
    const added = Array.from({ length: to - all.length }, () => new Particle({ texture, x: AWAY, y: AWAY, anchorX: 0.5, anchorY: 0.5, scaleX: 1 / scale, scaleY: 1 / scale }));
    if (added.length) { all.push(...added); view.addParticle(...added); }
  }
  grow(count);
  return {
    view,
    all,
    dynamic,
    get count() { return used; },
    ensure(n) {
      if (n <= all.length) return;
      grow(Math.max(n, Math.ceil(all.length * 1.5)));
    },
    park(i) { all[i]!.x = AWAY; all[i]!.y = AWAY; },
    parkFrom(n) {
      for (let i = n; i < used; i++) { all[i]!.x = AWAY; all[i]!.y = AWAY; }
      used = n;
    },
    update() { view.update(); },
  };
}
