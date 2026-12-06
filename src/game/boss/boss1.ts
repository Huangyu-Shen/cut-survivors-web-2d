// What a BOSS move is, plus the level correction and bounty shared by every BOSS.
// The moves themselves are data (data/bosses.json, built by ./moves).
import type { HazardShapeData } from '../combat/hazard';

export interface BossMove {
  id: string;
  /** Seconds before judgement fires (warning window). */
  warning: number;
  /** Seconds after judgement before the next move may start. */
  cooldown: number;
  /** Which hazard this move spawns (shape + params). */
  hazards: (centerX: number, centerY: number, rng: () => number, target: { x: number; y: number }) => HazardShapeData[];
  /** What the move deals when it lands; absent means the BOSS's own hazard damage. */
  damage?: number;
  /** HP% thresholds (descending) that trigger this move. Empty for scheduled moves. */
  hpTriggers?: number[];
  /** Whether this move can fire only once per fight. */
  once?: boolean;
}

/**
 * Level-correction multiplier for BOSS HP/damage.
 * Reference-level (player level ≈ BOSS level) → 1.
 * +8 levels over → 1.56
 * -10 levels under → 0.65
 * Linear interpolation between these anchors.
 */
export function levelCorrection(playerLevel: number, bossLevel: number): number {
  const delta = playerLevel - bossLevel;
  const anchors: Array<[number, number]> = [[-10, 0.65], [0, 1], [8, 1.56]];
  if (delta <= anchors[0]![0]) return anchors[0]![1];
  if (delta >= anchors[anchors.length - 1]![0]) return anchors[anchors.length - 1]![1];
  for (let i = 0; i < anchors.length - 1; i++) {
    const [d0, v0] = anchors[i]!;
    const [d1, v1] = anchors[i + 1]!;
    if (delta >= d0 && delta <= d1) {
      const k = (delta - d0) / (d1 - d0);
      return v0 + (v1 - v0) * k;
    }
  }
  return 1;
}

/**
 * Bounty for killing a BOSS.
 * Base 45 multiplied by a time coefficient:
 *   0:00 → 2.0 (early kill = big bonus)
 *   7:00 → 1.0 (no penalty)
 *   after 7:00 → linear penalty down to ~0.5 at 14:00
 */
export function bossBounty(elapsedSeconds: number): { gold: number; xp: number } {
  const tMin = elapsedSeconds / 60;
  // Linear from (0, 2.0) to (7, 1.0)
  let coeff = 2.0 - (1.0 / 7.0) * tMin;
  if (tMin > 7) coeff = Math.max(0.5, 1.0 - (0.5 / 7.0) * (tMin - 7));
  coeff = Math.max(0.1, coeff);
  const gold = Math.round(45 * coeff);
  return { gold, xp: gold };
}
