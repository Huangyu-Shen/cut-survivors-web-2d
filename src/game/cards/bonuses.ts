// What the held passive cards add to every other card (plan U19). Read from the cards' rows
// each step, so a card the hero cut and sealed keeps adding its share.
import type { CardState } from './behaviour';

/** Shares and flat numbers summed over every passive card in the loadout. */
export interface Bonuses {
  damage: number;
  /** Share by which cooldowns shrink, capped so a card never fires every step. */
  cooldown: number;
  count: number;
  radius: number;
  projSpeed: number;
  critChance: number;
  /** Added to the base crit multiplier. */
  critFactor: number;
}

/** The most cooldown the passives may remove. */
const COOLDOWN_CAP = 0.6;

/** Sums the passive rows of `states`. */
export function cardBonuses(states: readonly CardState[]): Bonuses {
  const sum: Bonuses = { damage: 0, cooldown: 0, count: 0, radius: 0, projSpeed: 0, critChance: 0, critFactor: 0 };
  for (const state of states) {
    if (state.card.template !== 'passive') continue;
    const row = state.card.levels[state.level]!;
    sum.damage += row.damageBonus ?? 0;
    sum.cooldown += row.cooldownReduction ?? 0;
    sum.count += row.countBonus ?? 0;
    sum.radius += row.radiusBonus ?? 0;
    sum.projSpeed += row.projSpeedBonus ?? 0;
    sum.critChance += row.critChance ?? 0;
    sum.critFactor += row.critFactorBonus ?? 0;
  }
  sum.cooldown = Math.min(COOLDOWN_CAP, sum.cooldown);
  sum.critChance = Math.min(1, sum.critChance);
  return sum;
}
