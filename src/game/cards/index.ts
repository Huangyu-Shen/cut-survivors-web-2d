import type { Behaviour, Behaviours } from './behaviour';
import type { Trait, TraitTuning } from '../../content';
import { projectile } from './projectile';
import { zhuiFengPref, lianSheTrait } from './posture';
import { melee } from './melee';
import { area } from './area';
import { orbit } from './orbit';
import { summon } from './summon';
import { passive } from './passive';
import { trigger } from './trigger';
import { economy } from './economy';

export { applyAffixes, attachAffix, attachRefusal, detachAffix, type AttachRefusal } from './affixes';
export type { AimSector, Behaviour, Behaviours, CardState, CardWorld, HitEffects, Point, Shot, TargetPreference, ZoneSpec } from './behaviour';
export { cardBonuses, currentBonuses, shotDamage, statModifiers, PASSIVE_ROW_BONUS, type Bonuses } from './bonuses';
export { buildCardStates, stepRunCards, addOwnedCard, resolveRow, resonanceStacks, makeShooter } from './runtime';

/**
 * Builds the starting-weapon behaviour for a stance trait (plan U6/KTD6). The
 * numbers come from `character.traitTuning`, never from this module, so a data
 * patch can retune 追锋/连射 without touching game code (Area E U5).
 */
export function buildTrait(trait: Trait, tuning: TraitTuning): Behaviour {
  if (trait === 'zhuifeng') {
    if (!tuning.zhuifeng) throw new Error('zhuifeng trait tuning is missing from data/characters.json');
    return projectile(zhuiFengPref(tuning.zhuifeng));
  }
  if (!tuning.lianshe) throw new Error('lianshe trait tuning is missing from data/characters.json');
  return lianSheTrait(projectile(), tuning.lianshe);
}

/** One behaviour for every template declared in TEMPLATES (content/cards.ts). */
export const BEHAVIOURS: Behaviours = {
  projectile: projectile(),
  melee: melee(),
  area: area(),
  orbit: orbit(),
  summon: summon(),
  passive: passive(),
  trigger: trigger(),
  economy: economy(),
};

export {
  cardReadout, READOUT_FIELD_COVERAGE, READOUT_INTERNAL_FIELDS, READOUT_METRIC_UNITS,
  type CardReadout, type ReadoutMetric, type ReadoutUnit,
} from './readout';
