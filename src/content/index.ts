// The tables in data/, typed. Game code gets its values from here as
// arguments, so rules never read a file themselves.
import config from '../../data/config.json';

export { readHordeTuning, type HordeTuning } from './horde';
export { CHARACTERS, LAYERS, characterById, readCharacters, readLayers, type Character, type Layer } from './characters';

/** The seed of a run when the address gives none. */
export const SEED: number = config.seed;

/** Master volume, 0 to 1. */
export const VOLUME: number = config.volume.value;

export { FAMILIES, MAX_LEVEL, MIN_WARNING, PROTOTYPES, ROSTER, SCHOOLS, TEMPLATES, allCards, readCards, type Card, type Family, type Prototype, type RosterEntry, type Row, type School, type Template } from './cards';
