// BOSS move definitions and schedule for the 断律巡狩者 (first floor BOSS).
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

/** First-floor BOSS moves, ordered by priority in a single-cycle schedule. */
export const BOSS1_MOVES: BossMove[] = [
  {
    id: 'sword-rain',
    warning: 1.2,
    cooldown: 2.5,
    hazards: (cx, cy) => {
      // Many small circles scattered around the arena. Simplified: 5 circles.
      const arr: HazardShapeData[] = [];
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        arr.push({ shape: 'circle', cx: cx + Math.cos(angle) * 200, cy: cy + Math.sin(angle) * 200, radius: 30 });
      }
      return arr;
    },
  },
  {
    id: 'piercing-line',
    warning: 0.8,
    cooldown: 2.0,
    hazards: (cx, cy, rng) => {
      const angle = rng() * Math.PI * 2;
      return [{
        shape: 'line',
        x1: cx - Math.cos(angle) * 300,
        y1: cy - Math.sin(angle) * 300,
        x2: cx + Math.cos(angle) * 300,
        y2: cy + Math.sin(angle) * 300,
        halfWidth: 20,
      }];
    },
  },
  {
    id: 'sword-ring',
    warning: 0.9,
    cooldown: 3.0,
    hazards: (cx, cy) => {
      const totalGapArc = 0.6 * 2 * Math.PI;
      const gapWidth = totalGapArc / 3;
      return [{
        shape: 'swordRing',
        cx, cy, innerRadius: 60, outerRadius: 80, gaps: 3, gapWidth, gapOffset: 0,
      }];
    },
  },
  {
    id: 'double-cut',
    warning: 1.0,
    cooldown: 3.5,
    once: true,
    hpTriggers: [0.5], // fires once when BOSS HP first drops to 50%
    hazards: (cx, cy) => {
      // Two cones from opposite directions.
      return [
        { shape: 'cone', cx, cy, angle: 0, halfAngle: Math.PI / 8, radius: 300 },
        { shape: 'cone', cx, cy, angle: Math.PI, halfAngle: Math.PI / 8, radius: 300 },
      ];
    },
  },
];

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
