import type { Behaviour, TargetPreference } from './behaviour';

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
  let aim = d > 0 ? Math.atan2(gy, gx) : Math.atan2(hero.faceY, hero.faceX);
  // A backward strike leaves away from where the hero looks, for enemies at his back.
  if ((row.backward ?? 0) > 0) aim += Math.PI;
  const count = row.count!;
  const baseSpread = world.defaultSpread ?? 0;
  // `spread` is the whole fan in radians; without it each gap uses injected defaultSpread.
  const gap = count > 1 ? (row.spread ?? baseSpread * (count - 1)) / (count - 1) : 0;
  // The optional burst is data-driven: a row without burstRadius fires a plain blade (invariant I1).
  const burst = row.burstRadius !== undefined
    ? {
      radius: row.burstRadius,
      damage: row.burstDamage ?? 0,
      burn: row.burnDamage !== undefined
        ? { damage: row.burnDamage, duration: row.burnDuration ?? 0, tick: row.burnTick ?? 0 }
        : undefined,
    }
    : undefined;
  for (let i = 0; i < count; i++) {
    const angle = aim + (i - (count - 1) / 2) * gap;
    world.shoot({
      x: hero.x, y: hero.y, dx: Math.cos(angle), dy: Math.sin(angle),
      speed: row.speed!, range: row.range!, damage: row.damage!, pierce: row.pierce!, homing: row.homing! > 0, source: state.source,
      width: row.width, armorPen: row.armorPen, cardId: state.card.id,
      returning: (row.returning ?? 0) > 0, returnDamageScale: row.returnDamageScale, burst,
    });
  }
};
