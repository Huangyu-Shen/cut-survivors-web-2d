// The difficulty table: how strong the enemies of each floor are, and how the strength
// keeps growing once a floor's crowd is at its cap. data/difficulty.json holds the
// numbers; this file checks them when the game starts and names the file and field
// when one is wrong. The rules read it through src/game/difficulty and nowhere else.
import difficultyFile from '../../data/difficulty.json';
import { LAYERS } from './characters';

/** Enemy hit points and damage of one floor, as a multiple of the enemy's own stats. */
export interface LayerBase {
  hp: number;
  damage: number;
}

/** Growth per minute once a floor's crowd has reached its cap (a share of the floor's base). */
export interface RageGrowth {
  hpPerMinute: number;
  damagePerMinute: number;
}

export interface DifficultyTuning {
  /** One entry per floor, in floor order. */
  baseLayers: readonly LayerBase[];
  rage: RageGrowth;
}

const FILE = 'data/difficulty.json';

function positive(row: unknown, key: string, where: string): number {
  const value = (row as Record<string, unknown> | undefined)?.[key];
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error(`${FILE}: ${where}.${key} must be a number above 0`);
  }
  return value;
}

/** Checks the table read from data/difficulty.json against the number of floors. */
export function readDifficulty(raw: unknown, layerCount: number): DifficultyTuning {
  const file = raw as { base?: { layers?: unknown }; rage?: unknown } | null;
  const rows = file?.base?.layers;
  if (!Array.isArray(rows)) throw new Error(`${FILE}: base.layers is missing`);
  if (rows.length !== layerCount) {
    throw new Error(`${FILE}: base.layers has ${rows.length} floors but the game has ${layerCount}`);
  }
  if (!file?.rage || typeof file.rage !== 'object') throw new Error(`${FILE}: rage is missing`);
  return {
    baseLayers: rows.map((row, i) => ({
      hp: positive(row, 'hp', `base.layers[${i}]`),
      damage: positive(row, 'damage', `base.layers[${i}]`),
    })),
    rage: {
      hpPerMinute: positive(file.rage, 'hpPerMinute', 'rage'),
      damagePerMinute: positive(file.rage, 'damagePerMinute', 'rage'),
    },
  };
}

export const DIFFICULTY: DifficultyTuning = readDifficulty(difficultyFile, LAYERS.length);
