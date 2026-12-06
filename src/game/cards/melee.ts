import type { Behaviour } from './behaviour';

/**
 * Melee blade swing: short-range arc hit every cooldown.
 * No projectile travel — hit is resolved immediately by the caller.
 */
export const melee = (): Behaviour => (state, row, world, dt) => {
  state.wait -= dt;
  if (state.wait > 0) return;
  state.wait = row.cooldown!;
  const { hero } = world;
  world.shoot({
    x: hero.x, y: hero.y,
    dx: hero.faceX, dy: hero.faceY,
    speed: 0, range: row.radius!, damage: row.damage!,
    pierce: 1, homing: false, source: state.source,
  });
};
