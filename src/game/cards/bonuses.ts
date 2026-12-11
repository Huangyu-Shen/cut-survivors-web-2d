// What the held passive cards add to every other card (plan U19). Read from the cards' rows
// each step, so a card the hero cut and sealed keeps adding its share.
import type { EssenceTuning, Template } from '../../content';
import type { PlayerStats, StatModifier } from '../player/stats';
import type { CardState } from './behaviour';
import type { Run } from '../world/run';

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
  /** Share of the stance's max HP added to it (p_vitality). */
  maxHpBonus: number;
  /** Flat armour added to the stance's armour (p_armor). */
  armorBonus: number;
  /** Flat shield granted when the card enters the loadout (p_shield). */
  maxShield: number;
  /** Chance to ignore a hit entirely (p_evasion), capped by compileStats at 1. */
  dodgeBonus: number;
  /** Share of the stance's speed added to it (p_speed). */
  speedBonus: number;
  /** Share of max HP healed per second (p_regen). */
  regenPerSec: number;
  /** Deaths survived and the HP share restored on each (p_revive). */
  reviveCount: number;
  reviveHpPercent: number;
  /** Seconds of invulnerability after each revive (p_revive, KTD6). */
  reviveInvuln: number;
  /** Share of dealt damage healed back (p_lifesteal). */
  lifesteal: number;
  /** Seconds between invulnerability windows and how long each lasts (p_invuln). */
  invulnPeriod: number;
  invulnDuration: number;
  /** Share of enemy armour the hero's hits ignore (p_focus). */
  armorPen: number;
  /** Damage added per duplicate of the same school, and the stack cap (p_resonance). */
  resonanceBonus: number;
  maxStacks: number;
  /** Share added to every card's range (p_magnet). */
  rangeBonus: number;
  /** Enemies inside this radius move slower by `slowAmount` (p_slowaura). */
  slowRadius: number;
  slowAmount: number;
  /** Extra damage from summon cards (p_curse) and extra duration (p_duration). */
  summonDamage: number;
  durationBonus: number;
  /** Shares added to kill XP and gold (p_growth, p_greed). */
  xpBonus: number;
  goldBonus: number;
  /** Chance that a card pick also raises that card one level (p_comprehension). */
  autoLevelUpChance: number;
  /** Kills needed per summon credit and credits granted each time (p_leftover). */
  enemiesPerSummon: number;
  summonCount: number;
  /** Extra level-up choices offered on top of the base count (p_luck). */
  offerBonus: number;
}

/** Sums the passive rows of `states`; together they remove at most `cooldownCap` of a cooldown. */
export function cardBonuses(states: readonly CardState[], cooldownCap = 1): Bonuses {
  const sum: Bonuses = {
    damage: 0, cooldown: 0, count: 0, radius: 0, projSpeed: 0, critChance: 0, critFactor: 0,
    maxHpBonus: 0, armorBonus: 0, maxShield: 0, dodgeBonus: 0, speedBonus: 0, regenPerSec: 0,
    reviveCount: 0, reviveHpPercent: 0, reviveInvuln: 0, lifesteal: 0, invulnPeriod: 0, invulnDuration: 0, armorPen: 0,
    resonanceBonus: 0, maxStacks: 0, rangeBonus: 0, slowRadius: 0, slowAmount: 0, summonDamage: 0, durationBonus: 0,
    xpBonus: 0, goldBonus: 0, autoLevelUpChance: 0, enemiesPerSummon: 0, summonCount: 0, offerBonus: 0,
  };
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
    sum.maxHpBonus += row.maxHpBonus ?? 0;
    sum.armorBonus += row.armorBonus ?? 0;
    sum.maxShield += row.maxShield ?? 0;
    sum.dodgeBonus += row.dodgeBonus ?? 0;
    sum.speedBonus += row.speedBonus ?? 0;
    sum.regenPerSec += row.regenPerSec ?? 0;
    sum.reviveCount += row.reviveCount ?? 0;
    sum.reviveHpPercent += row.reviveHpPercent ?? 0;
    sum.reviveInvuln += row.reviveInvulnSeconds ?? 0;
    sum.lifesteal += row.lifestealPercent ?? 0;
    sum.invulnPeriod += row.invulnPeriod ?? 0;
    sum.invulnDuration += row.invulnDuration ?? 0;
    sum.armorPen += row.armorPenBonus ?? 0;
    sum.resonanceBonus += row.resonanceBonus ?? 0;
    sum.rangeBonus += row.rangeBonus ?? 0;
    sum.summonDamage += row.summonDamageBonus ?? 0;
    sum.durationBonus += row.durationBonus ?? 0;
    sum.maxStacks = Math.max(sum.maxStacks, row.maxStacks ?? 0);
    sum.slowRadius = Math.max(sum.slowRadius, row.slowRadius ?? 0);
    sum.slowAmount = Math.max(sum.slowAmount, row.slowAmount ?? 0);
    sum.xpBonus += row.xpBonus ?? 0;
    sum.goldBonus += row.goldBonus ?? 0;
    sum.autoLevelUpChance += row.autoLevelUpChance ?? 0;
    sum.enemiesPerSummon += row.enemiesPerSummon ?? 0;
    sum.summonCount += row.summonCount ?? 0;
    sum.offerBonus += row.offerBonus ?? 0;
  }
  sum.cooldown = Math.min(cooldownCap, sum.cooldown);
  sum.critChance = Math.min(1, sum.critChance);
  return sum;
}

/** Folds accumulated school essence bonuses into compiled passive bonuses. */
export function applyEssenceBonuses(
  bonus: Bonuses,
  essence: Readonly<Record<string, number>>,
  tuning: EssenceTuning | null,
  cooldownCap = 1,
): Bonuses {
  if (!tuning) return bonus;
  bonus.critChance = Math.min(1, bonus.critChance + (essence.precision ?? 0) * tuning.precisionCritChance);
  bonus.cooldown = Math.min(cooldownCap, bonus.cooldown + (essence.barrage ?? 0) * tuning.barrageCooldown);
  bonus.radius += (essence.melee ?? 0) * tuning.meleeRadius;
  bonus.durationBonus += (essence.element ?? 0) * tuning.elementDuration;
  bonus.damage += (essence.summon ?? 0) * tuning.summonDamage;
  return bonus;
}

/**
 * The live passive + essence totals for a run. The one place the card clock,
 * the hero stat refresh and the HUD readout share (plan U2/KTD1); callers may
 * pass an explicit state list when driving `stepRunCards` directly.
 */
export function currentBonuses(run: Run, states: readonly CardState[] = run.cardStates): Bonuses {
  const cap = run.bulletTuning?.cooldownCap;
  return applyEssenceBonuses(cardBonuses(states, cap), run.essence, run.essenceTuning, cap);
}

/**
 * Passive row key → the `Bonuses` field it feeds. The readout uses it to show
 * "this card's share" and "current total" from one table; a consistency test
 * locks it to `cardBonuses` so the two can't drift (plan U2/KTD2).
 */
export const PASSIVE_ROW_BONUS: Readonly<Record<string, keyof Bonuses>> = {
  damageBonus: 'damage',
  cooldownReduction: 'cooldown',
  countBonus: 'count',
  radiusBonus: 'radius',
  projSpeedBonus: 'projSpeed',
  critChance: 'critChance',
  critFactorBonus: 'critFactor',
  maxHpBonus: 'maxHpBonus',
  armorBonus: 'armorBonus',
  maxShield: 'maxShield',
  dodgeBonus: 'dodgeBonus',
  speedBonus: 'speedBonus',
  regenPerSec: 'regenPerSec',
  reviveCount: 'reviveCount',
  reviveHpPercent: 'reviveHpPercent',
  reviveInvulnSeconds: 'reviveInvuln',
  lifestealPercent: 'lifesteal',
  invulnPeriod: 'invulnPeriod',
  invulnDuration: 'invulnDuration',
  armorPenBonus: 'armorPen',
  resonanceBonus: 'resonanceBonus',
  maxStacks: 'maxStacks',
  rangeBonus: 'rangeBonus',
  slowRadius: 'slowRadius',
  slowAmount: 'slowAmount',
  summonDamageBonus: 'summonDamage',
  durationBonus: 'durationBonus',
  xpBonus: 'xpBonus',
  goldBonus: 'goldBonus',
  autoLevelUpChance: 'autoLevelUpChance',
  enemiesPerSummon: 'enemiesPerSummon',
  summonCount: 'summonCount',
  offerBonus: 'offerBonus',
};

/**
 * Turns the share-based passive bonuses into flat mods against the stance base.
 * `p_vitality` and `p_speed` are proportional, so they need the base values;
 * armour and shield are already flat.
 */
export function statModifiers(bonus: Bonuses, base: PlayerStats): StatModifier[] {
  return [{
    maxHp: base.maxHp * bonus.maxHpBonus,
    armor: bonus.armorBonus,
    speed: base.speed * bonus.speedBonus,
    maxShield: bonus.maxShield,
    dodge: bonus.dodgeBonus,
  }];
}

/**
 * The one damage formula every card shot goes through: passive damage,
 * summon bonus (p_curse), resonance stacks (p_resonance), then crit.
 */
export function shotDamage(
  base: number,
  template: Template,
  bonus: Bonuses,
  schoolStacks: number,
  crit: boolean,
  critBase: number,
): number {
  let damage = base * (1 + bonus.damage) * (1 + bonus.resonanceBonus * schoolStacks);
  if (template === 'summon') damage *= 1 + bonus.summonDamage;
  if (crit) damage *= critBase + bonus.critFactor;
  return damage;
}
