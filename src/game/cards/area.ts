import type { Behaviour } from './behaviour';

/**
 * Area effect: every cooldown a burst lands, hitting everything inside row.radius.
 * With row.range it falls on the nearest enemy within that range (a strike); without, around the hero.
 * Extra row numbers: knockback (slide enemies out), pull (slide them in), slow and slowDuration,
 * shield and shieldCap (the hero gains shield).
 */
export const area = (): Behaviour => (state, row, world, dt) => {
  state.wait -= dt;
  if (state.wait > 0) return;
  let { x, y } = world.hero;
  if (row.range !== undefined) {
    const target = world.nearest(world.hero, row.range);
    if (!target) return;
    x = target.x; y = target.y;
  }
  state.wait = row.cooldown!;
  world.shoot({
    x, y,
    dx: 0, dy: 0,
    speed: 0, range: row.radius!, damage: row.damage!,
    pierce: 0, homing: false, source: state.source,
    push: row.pull ? -row.pull : row.knockback,
    slow: row.slow, slowFor: row.slowDuration,
    shield: row.shield, shieldCap: row.shieldCap,
    goldPerHit: row.goldPerHit,
  });
};
