import type { Behaviours } from './behaviour';
import { projectile } from './projectile';
import { melee } from './melee';
import { area } from './area';
import { passive } from './passive';

export type { Behaviour, Behaviours, CardState, CardWorld, Point, Shot, TargetPreference } from './behaviour';

/** One behaviour for each template that has cards. */
export const BEHAVIOURS: Behaviours = {
  projectile: projectile(),
  melee: melee(),
  area: area(),
  passive: passive(),
};
