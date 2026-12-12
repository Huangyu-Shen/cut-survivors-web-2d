// The multiple a floor's own clock puts on enemy hit points and damage: tight at the
// start of the floor, looser in the middle, tight again before the BOSS. Pure; the points
// come from data/difficulty.json.

/** Linear between the points, held flat before the first and after the last. */
export function curveAt(points: readonly (readonly [number, number])[], seconds: number): number {
  const first = points[0];
  if (!first || seconds <= first[0]) return first ? first[1] : 1;
  for (let i = 1; i < points.length; i++) {
    const [t1, v1] = points[i]!;
    if (seconds <= t1) {
      const [t0, v0] = points[i - 1]!;
      return v0 + ((v1 - v0) * (seconds - t0)) / (t1 - t0);
    }
  }
  return points[points.length - 1]![1];
}
