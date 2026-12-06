// Experience on the ground. At the limit a new piece joins the nearest one, so
// the field never holds more and nothing is lost.
import type { Horde } from '../world/horde';

/** Leaves experience worth value at (x, y). */
export function drop(horde: Horde, x: number, y: number, value: number): void {
  const p = horde.xp;
  horde.xpDropped += value;
  const i = p.pool.take();
  if (i >= 0) { p.x[i] = x; p.y[i] = y; p.value[i] = value; return; }
  let best = -1, bestFar = Infinity;
  for (let j = 0; j < p.pool.end; j++) {
    const far = (p.x[j]! - x) ** 2 + (p.y[j]! - y) ** 2;
    if (p.pool.alive[j] && far < bestFar) { best = j; bestFar = far; }
  }
  if (best >= 0) p.value[best]! += value;
}

/** The hero picks up what is within reach. */
export function gather(horde: Horde): void {
  const { xp: p, hero, tuning } = horde, reach = tuning.hero.pickupRadius ** 2;
  for (let i = 0; i < p.pool.end; i++) {
    if (!p.pool.alive[i] || (p.x[i]! - hero.x) ** 2 + (p.y[i]! - hero.y) ** 2 > reach) continue;
    horde.xpCollected += p.value[i]!;
    p.pool.free(i);
  }
}
