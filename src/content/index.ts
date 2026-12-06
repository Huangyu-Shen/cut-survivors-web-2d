// The tables in data/, typed. Game code gets its values from here as
// arguments, so rules never read a file themselves.
import config from '../../data/config.json';

export { readHordeTuning, type HordeTuning } from './horde';
export { CHARACTERS, LAYERS, characterById, readCharacters, readLayers, type Character, type Layer } from './characters';
export { BOSSES, CUT_MOVES, readBosses, readCutMoves, type BossDef, type BossMoveDef, type CutMoveTuning, type ShapeDef } from './bosses';
export { ENEMIES, enemyById, readEnemies, type EnemyAI, type EnemyDef } from './enemies';

/** The seed of a run when the address gives none. */
export const SEED: number = config.seed;

/** Master volume, 0 to 1. */
export const VOLUME: number = config.volume.value;

export { FAMILIES, MAX_LEVEL, MIN_WARNING, PROTOTYPES, ROSTER, SCHOOLS, TEMPLATES, allCards, readCards, type Card, type Family, type Prototype, type RosterEntry, type Row, type School, type Template } from './cards';
export { SLOT_CAPS, REFRESH_PRICES, XP_CURVE, LOOT, BULLETS, type BulletTuning, type LootTuning, OFFER_POOL_WEIGHTS, MAIN_ATTACK_GUARANTEE_LEVEL, MERCHANT, xpForLevel } from './constants';
