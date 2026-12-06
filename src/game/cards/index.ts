import type { Behaviours } from './behaviour';
import { projectile } from './projectile';

export type { Behaviour, Behaviours, CardState, CardWorld, Point, Shot } from './behaviour';

/** One behaviour for each template that has cards. */
export const BEHAVIOURS: Behaviours = { projectile };
