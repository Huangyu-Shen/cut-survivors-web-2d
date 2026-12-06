// A fixed number of particles of one size: unused ones wait off the screen, so
// nothing is added or removed during battle.
import { Particle, ParticleContainer, type Texture } from 'pixi.js';

const AWAY = -10000;

export interface Sheet {
  readonly view: ParticleContainer;
  readonly all: readonly Particle[];
  /** Moves particle i off the screen. */
  park(i: number): void;
  /** Call after parking or placing anything not in the dynamic properties. */
  update(): void;
}

/**
 * count particles starting as texture, drawn at scale device pixels to a logical
 * pixel. turns says whether they also rotate and fade.
 */
export function sheet(count: number, texture: Texture, scale: number, turns = false): Sheet {
  const view = new ParticleContainer({ dynamicProperties: { position: true, uvs: true, rotation: turns, color: turns, vertex: false } });
  const all = Array.from({ length: count }, () => new Particle({ texture, x: AWAY, y: AWAY, anchorX: 0.5, anchorY: 0.5, scaleX: 1 / scale, scaleY: 1 / scale }));
  if (all.length) view.addParticle(...all);
  return {
    view, all,
    park(i) { all[i]!.x = AWAY; all[i]!.y = AWAY; },
    update() { view.update(); },
  };
}
