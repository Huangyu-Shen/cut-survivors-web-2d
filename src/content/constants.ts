// Game-wide tuning constants read from data/constants.json at import time.
import constants from '../../data/constants.json';

export const SLOT_CAPS: { attack: number; support: number } = constants.slot_caps;
export const REFRESH_PRICES: readonly number[] = constants.refresh_prices;
export const XP_CURVE: readonly (readonly [number, number])[] =
  (constants.xp_curve as unknown) as readonly (readonly [number, number])[];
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
