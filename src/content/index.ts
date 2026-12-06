// The tables in data/, typed. Game code gets its values from here as
// arguments, so rules never read a file themselves.
import config from '../../data/config.json';

export { readHordeTuning, type HordeTuning } from './horde';

/** The values the rules read. */
export interface Tuning {
  /** Speed of the player's square, in logical pixels a second. */
  speed: number;
}

/** The seed of a run when the address gives none. */
export const SEED: number = config.seed;

/** Master volume, 0 to 1. */
export const VOLUME: number = config.volume.value;

/** The values the rules read, from data/config.json. */
export const TUNING: Tuning = { speed: config.speed.value };
export { FAMILIES, MAX_LEVEL, MIN_WARNING, PROTOTYPES, ROSTER, SCHOOLS, TEMPLATES, allCards, readCards, type Card, type Family, type Prototype, type RosterEntry, type Row, type School, type Template } from './cards';
