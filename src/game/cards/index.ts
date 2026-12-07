import type { Behaviours } from './behaviour';
import { projectile } from './projectile';
import { melee } from './melee';
import { area } from './area';
import { orbit } from './orbit';
import { summon } from './summon';
import { passive } from './passive';
import { trigger } from './trigger';
import { economy } from './economy';

export type { Behaviour, Behaviours, CardState, CardWorld, Point, Shot, TargetPreference, ZoneSpec } from './behaviour';
export { applyEssenceBonuses, cardBonuses, shotDamage, statModifiers, type Bonuses } from './bonuses';
export { buildCardStates, stepRunCards, addOwnedCard, resolveRow, resonanceStacks, makeShooter } from './runtime';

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
