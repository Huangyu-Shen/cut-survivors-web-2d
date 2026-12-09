// Spawns enemies according to layer curve + rage. Weights come from EnemyDef.weight in data/enemies.json.
import type { EnemyDef, Layer } from '../../content';

/** Linear interpolation between key points [t, value]; flat before the first and after the last. */
function lerpPoints(pts: readonly (readonly [number, number])[], t: number): number {
  if (t <= pts[0]![0]) return pts[0]![1];
  for (let i = 0; i < pts.length - 1; i++) {
    const [t0, v0] = pts[i]!, [t1, v1] = pts[i + 1]!;
    if (t <= t1) return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
  }
  return pts[pts.length - 1]![1];
}

/** Returns the target enemy count at time t (seconds) in this layer, by linear interpolation. */
export function targetFromCurve(layer: Layer, t: number): number {
  return Math.round(lerpPoints(layer.curve, t));
}

/** The most enemies per second that may appear at time t on this floor. */
export function spawnRateAt(layer: Layer, t: number): number {
  return lerpPoints(layer.spawnRate, t);
}

/** True once the floor's spawn curve has ended: the spawner is in its rage phase.
 *  Shared with `rageMultipliers` so telemetry and spawning agree (plan U7/KTD8). */
export function isFrenzied(layer: Layer, t: number): boolean {
  return t >= layer.curve[layer.curve.length - 1]![0];
}

/**
 * The first layer time at which the count target reaches the layer's cap, used by
 * the stress page to start a measured run with the field already full.
 *
 * @example
 * timeAtTargetCap(LAYERS[0]); // 620: 800 from the curve plus ten increments of 120
 */
export function timeAtTargetCap(layer: Layer): number {
  const lastPt = layer.curve[layer.curve.length - 1]!;
  const steps = Math.ceil((layer.rage.targetCap - lastPt[1]) / layer.rage.targetIncrement);
  return lastPt[0] + Math.max(0, steps) * layer.rage.targetInterval;
}

/**
 * Rage multipliers:
 *   1. After the curve's last point, add targetIncrement enemies every targetInterval seconds.
 *   2. Target count caps at targetCap.
 *   3. Once cap is reached, every additional minute hp scales by hpPerMinute and damage by damagePerMinute.
 *
 * hp/damage scaling starts from the moment cap is reached, NOT from the curve's last point.
 */
export function rageMultipliers(layer: Layer, t: number): { hp: number; damage: number; targetCount: number } {
  const lastPt = layer.curve[layer.curve.length - 1]!;
  const baseCount = lastPt[1];
  const rageElapsed = isFrenzied(layer, t) ? t - lastPt[0] : 0;
  const rageSteps = Math.floor(rageElapsed / layer.rage.targetInterval);
  const uncappedCount = baseCount + rageSteps * layer.rage.targetIncrement;
  const targetCount = Math.min(uncappedCount, layer.rage.targetCap);

  if (targetCount < layer.rage.targetCap) {
    // Still growing target count — no per-enemy scaling yet.
    return { hp: 1, damage: 1, targetCount };
  }

  // Calculate when cap was reached so hp/damage scaling starts there, not from curve end.
  const stepsToCap = Math.ceil((layer.rage.targetCap - baseCount) / layer.rage.targetIncrement);
  const tAtCap = lastPt[0] + stepsToCap * layer.rage.targetInterval;
  const minutesAfterCap = Math.max(0, (t - tAtCap) / 60);

  return {
    hp: 1 + layer.rage.hpPerMinute * minutesAfterCap,
    damage: 1 + layer.rage.damagePerMinute * minutesAfterCap,
    targetCount,
  };
}

/** How many enemies should be out at time t on this floor: the curve first, then rage takes over. */
export function targetCount(layer: Layer, t: number): number {
  const lastT = layer.curve[layer.curve.length - 1]![0];
  return t < lastT ? targetFromCurve(layer, t) : rageMultipliers(layer, t).targetCount;
}

/** Picks an enemy def from the weighted pool respecting layer, layer-specific time locks, and live caps. */
export function pickEnemy(
  defs: readonly EnemyDef[],
  rng: () => number,
  t: number,
  floor = 1,
  liveCounts?: ReadonlyMap<string, number>,
): EnemyDef {
  const eligible = defs.filter(d => {
    if (d.notSpawned) return false;
    if ((d.fromLayer ?? 1) > floor) return false;
    if (floor === 1 && d.layer1OnlyAfter !== undefined && t < d.layer1OnlyAfter) return false;
    if (floor === (d.fromLayer ?? 1) && d.minLayerTime !== undefined && t < d.minLayerTime) return false;
    return true;
  });
  const uncapped = liveCounts
    ? eligible.filter(d => d.maxOnScreen === undefined || (liveCounts.get(d.id) ?? 0) < d.maxOnScreen)
    : eligible;
  const pool = uncapped.length > 0 ? uncapped : eligible;
  const totalWeight = pool.reduce((s, d) => s + (d.weight ?? 1), 0);
  let r = rng() * totalWeight;
  for (const d of pool) {
    r -= d.weight ?? 1;
    if (r <= 0) return d;
  }
  return pool[pool.length - 1]!;
}
