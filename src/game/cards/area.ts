import type { Behaviour } from './behaviour';

/**
 * Area effect: every cooldown spawns a radial damage zone around the hero,
 * lasting row.duration seconds, ticking every row.tick.
 */
export const area = (): Behaviour => (state, row, world, dt) => {
  state.wait -= dt;
  if (state.wait > 0) return;
  state.wait = row.cooldown!;
  const { hero } = world;
  world.shoot({
    x: hero.x, y: hero.y,
    dx: 0, dy: 0,
    speed: 0, range: row.radius!, damage: row.damage!,
    pierce: 0, homing: false, source: state.source,
  });
};
