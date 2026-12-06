// Game-wide tuning constants read from data/constants.json at import time.
import constants from '../../data/constants.json';

export const SLOT_CAPS: { attack: number; support: number } = constants.slot_caps;
export const REFRESH_PRICES: readonly number[] = constants.refresh_prices;
/**
 * XP needed to reach each level, [level, total]: going from level L to L+1 costs
 * base × growth^(L-1), so the totals are those costs added up.
 */
function buildXpCurve(): (readonly [number, number])[] {
  const { base, growth, maxLevel } = constants.xp;
  const curve: (readonly [number, number])[] = [[1, 0]];
  let total = 0;
  for (let level = 2; level <= maxLevel; level++) {
    total += base * growth ** (level - 2);
    curve.push([level, Math.round(total)]);
  }
  return curve;
}
export const XP_CURVE: readonly (readonly [number, number])[] = buildXpCurve();

/** How blades fly: hit radius, how fast homing ones turn (radians per second), and how far they look for a target. */
export interface BulletTuning { radius: number; turnRate: number; homingReach: number; /** Damage multiplier of a crit before any bonus. */ critBase: number; /** The most cooldown the passives may remove together. */ cooldownCap: number; /** The most enemy armour any hit may ignore. */ armorPenCap: number }
export const BULLETS: BulletTuning = { ...constants.bullets, armorPenCap: constants.combat.armor_pen_cap };

/** What a kill gives: XP face value falls with time on the floor (key points [seconds, multiplier]); gold drops by chance. */
export interface LootTuning {
  xpTime: readonly (readonly [number, number])[];
  goldChance: number;
  goldAmount: number;
  /** Gold from the kinds that always drop some. */
  goldGuaranteed: number;
}
export const LOOT: LootTuning = { xpTime: constants.xp_time as unknown as LootTuning['xpTime'], ...constants.loot };
export const OFFER_POOL_WEIGHTS = constants.offer_pool_weights;
/** When the merchant comes (seconds into the run), how long he stays, the warning lead and how far from the hero he sets up. */
export const MERCHANT: { visits: readonly number[]; stay: number; notice: number; distance: number } = constants.merchant;
export const MAIN_ATTACK_GUARANTEE_LEVEL: number = constants.main_attack_guarantee_level;

/** Returns the XP needed to reach level `level` (1-based). */
export function xpForLevel(level: number): number {
  if (level <= 1) return 0;
  // Find the row where level matches. Curve is [[level, xp], ...].
  const row = XP_CURVE.find(([lv]) => lv === level);
  if (!row) {
    // Extrapolate beyond the curve (rare). Use last row and a 30% growth factor.
    const last = XP_CURVE[XP_CURVE.length - 1]!;
    const extra = level - last[0];
    return Math.round(last[1] * Math.pow(1.3, extra));
  }
  return row[1];
}
