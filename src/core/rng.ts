/**
 * A seeded random number generator (mulberry32). Every gameplay random call
 * reads one of these, never Math.random, so a replay repeats exactly.
 *
 * @example
 * const rng = makeRng(7);
 * const roll = rng(); // 0 <= roll < 1, the same on every run
 */
export function makeRng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
