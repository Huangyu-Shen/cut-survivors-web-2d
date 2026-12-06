import type { Behaviour } from './behaviour';

/**
 * Orbit zone: persistent ring of damage around the hero.
 * Semantics: hero position is zone center, row.radius is ring inner/outer,
 * row.count is bullet-or projectile count around the ring. Row.hit_interval
 * controls the fire rate per projectile. Integration layer handles ticking
 * and rendering — this behaviour is a placeholder.
 */
export const orbit = (): Behaviour => (_state, _row, _world, _dt) => {
  // Orbit ticking and projectile emission live in integration layer.
  // No-op here — exists only so effect.test.ts can iterate templates.
};
