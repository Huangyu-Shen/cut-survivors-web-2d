import type { Behaviour, Behaviours } from './behaviour';
import type { Trait } from '../../content';
import { projectile } from './projectile';
import { zhuiFengPref, lianSheTrait } from './posture';
import { melee } from './melee';
import { area } from './area';
import { orbit } from './orbit';
import { summon } from './summon';
import { passive } from './passive';
import { trigger } from './trigger';
import { economy } from './economy';

export type { Behaviour, Behaviours, CardState, CardWorld, Point, Shot, TargetPreference, ZoneSpec } from './behaviour';
export { applyEssenceBonuses, cardBonuses, currentBonuses, shotDamage, statModifiers, PASSIVE_ROW_BONUS, type Bonuses } from './bonuses';
export { buildCardStates, stepRunCards, addOwnedCard, resolveRow, resonanceStacks, makeShooter } from './runtime';

/** Stance trait behaviours that wrap the starting weapon, selected by Character.trait (plan U6/KTD6). */
export const TRAIT_BEHAVIOURS: Record<Trait, Behaviour> = {
  zhuifeng: projectile(zhuiFengPref),
  lianshe: lianSheTrait(projectile()),
};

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
