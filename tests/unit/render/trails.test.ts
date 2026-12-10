// Area F M3 review hygiene: the flight trail pool is one fixed 512-particle ring,
// so a 2000-enemy field reuses slots instead of ever allocating a new particle.
import { describe, expect, it } from 'vitest';
import { Texture } from 'pixi.js';
import { TRAIL_TUNING } from '../../../src/content';
import { makeTrails } from '../../../src/render/fx/trails';

describe('trail pool', () => {
  it('is a fixed 512-particle ring that recycles its oldest slot', () => {
    const trails = makeTrails(Texture.EMPTY);
    expect(trails.capacity).toBe(512);
    expect(trails.capacity).toBe(TRAIL_TUNING.capacity);
    const particles = trails.view.particleChildren;
    expect(particles).toHaveLength(512);
    // Overflow replaces the oldest particle instead of growing the container.
    const total = trails.capacity + 40;
    for (let i = 0; i < total; i++) trails.emit(i, 0, '#ff0000', 'spark', 0, 0);
    expect(trails.view.particleChildren).toHaveLength(512);
    expect(trails.count()).toBe(512);
    // Slot 0 was reused by the first overflow particle; slot 39 holds the newest.
    expect(particles[0]!.x).toBe(trails.capacity);
    expect(particles[39]!.x).toBe(total - 1);
    expect(particles[40]!.x).toBe(40);
  });

  it('never spends a slot on the "none" trail and parks the dead', () => {
    const trails = makeTrails(Texture.EMPTY);
    trails.emit(5, 5, '#ffffff', 'none', 0, 0);
    expect(trails.count()).toBe(0);
    trails.emit(7, 9, '#ffffff', 'blade', 100, 0);
    expect(trails.count()).toBe(1);
    trails.update(TRAIL_TUNING.life + 0.01);
    expect(trails.count()).toBe(0);
    expect(trails.view.particleChildren[0]!.x).toBe(-10000);
    expect(trails.view.particleChildren[0]!.y).toBe(-10000);
  });
});
