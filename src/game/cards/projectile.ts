import type { Behaviour, TargetPreference } from './behaviour';

/** Radians between two blades of one cast. */
const SPREAD = 0.14;

/**
 * Fires a fan of blades at the best enemy in range; holds until one is there.
 * Accepts an optional target preference for stance-trait-specific selection.
 */
export const projectile = (pref?: TargetPreference): Behaviour => (state, row, world, dt) => {
  state.wait -= dt;
  if (state.wait > 0) return;
  const { hero } = world;
  const target = world.nearest(hero, row.range!, pref);
  if (!target) return;
  state.wait = row.cooldown!;
  const gx = target.x - hero.x, gy = target.y - hero.y, d = Math.hypot(gx, gy);
  // An enemy on the hero's centre still gets hit: shoot where the hero faces.
  const aim = d > 0 ? Math.atan2(gy, gx) : Math.atan2(hero.faceY, hero.faceX);
  const count = row.count!;
  for (let i = 0; i < count; i++) {
    const angle = aim + (i - (count - 1) / 2) * SPREAD;
    world.shoot({
      x: hero.x, y: hero.y, dx: Math.cos(angle), dy: Math.sin(angle),
      speed: row.speed!, range: row.range!, damage: row.damage!, pierce: row.pierce!, homing: row.homing! > 0, source: state.source,
    });
  }
};
