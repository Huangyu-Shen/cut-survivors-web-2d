// What a BOSS move is, plus the level correction and bounty shared by every BOSS.
// The moves themselves are data (data/bosses.json, built by ./moves); scaling comes from data/constants.json.
import type { BossScalingTuning } from '../../content';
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
 * Level-correction multiplier for BOSS HP/damage using injected scaling anchors.
 */
export function levelCorrection(playerLevel: number, bossLevel: number, scaling: BossScalingTuning): number {
  const delta = playerLevel - bossLevel;
  const anchors = scaling.anchors;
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
 * Bounty for killing a BOSS, parameterized from data/constants.json boss_scaling.
 */
export function bossBounty(elapsedSeconds: number, scaling: BossScalingTuning): { gold: number; xp: number } {
  const tMin = elapsedSeconds / 60;
  const earlySpan = scaling.bountyEarlyMult - 1;
  let coeff = scaling.bountyEarlyMult - (earlySpan / scaling.bountyMidMinutes) * tMin;
  if (tMin > scaling.bountyMidMinutes) {
    const lateDrop = 1 - scaling.bountyLateFloor;
    coeff = Math.max(scaling.bountyLateFloor, 1 - (lateDrop / scaling.bountyMidMinutes) * (tMin - scaling.bountyMidMinutes));
  }
  coeff = Math.max(scaling.bountyMinCoeff, coeff);
  const gold = Math.round(scaling.bountyBase * coeff);
  return { gold, xp: gold };
}
