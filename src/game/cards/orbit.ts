import type { Behaviour } from './behaviour';

/**
 * Orbit: row.count blades circle the hero at row.distance, turning row.spin radians a second.
 * Every row.hit_interval each blade lands a hit of row.radius where it is.
 * With row.period the blades breathe: in for half the period, then out, and the outward half hits
 * for row.burstFactor times the damage.
 */
export const orbit = (): Behaviour => (state, row, world, dt) => {
  state.angle = (state.angle ?? 0) + row.spin! * dt;
  state.clock = (state.clock ?? 0) + dt;
  state.wait -= dt;
  if (state.wait > 0) return;
  state.wait = row.hit_interval!;
  let distance = row.distance ?? row.radius!, damage = row.damage!;
  if (row.period) {
    const phase = (state.clock % row.period) / row.period;
    // Inward from the full ring to a quarter of it, then back out.
    const open = phase < 0.5 ? 1 - phase * 2 * 0.75 : 0.25 + (phase - 0.5) * 2 * 0.75;
    distance *= open;
    if (phase >= 0.5) damage *= row.burstFactor ?? 1;
  }
  const { hero } = world, count = row.count!;
  for (let i = 0; i < count; i++) {
    const a = state.angle + (i * Math.PI * 2) / count;
    world.shoot({
      x: hero.x + Math.cos(a) * distance, y: hero.y + Math.sin(a) * distance,
      dx: 0, dy: 0, speed: 0, range: row.radius!, damage,
      pierce: 0, homing: false, source: state.source,
    });
  }
};
