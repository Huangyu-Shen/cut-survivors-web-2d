// The one place that decides how strong the enemies are right now. Spawning, elites, the
// BOSS and its moves all read these factors; nothing else multiplies by a floor's
// strength, so a later change to how hard the game is lands here and nowhere else.
// The numbers arrive as `run.difficultyTuning` (from data/difficulty.json).
import type { DifficultyTuning } from '../../content';
import { curveAt } from './curve';
import { rageProgress } from '../layers/spawner';
import { currentLayer, layerTime, type Run } from '../world/run';

/** What to multiply enemy stats and the crowd by. 1 means the enemy's own numbers. */
export interface Scale {
  /** Hit points of a newly spawned enemy. */
  hp: number;
  /** Damage of enemies and of BOSS moves. */
  damage: number;
  /** The number of enemies the floor tries to keep out. */
  count: number;
  /** How fast new enemies appear. */
  rate: number;
}

/** No tuning (a run built without difficulty data): the enemy's own numbers. */
const PLAIN: Scale = { hp: 1, damage: 1, count: 1, rate: 1 };

/**
 * The strength of a floor before anything grows over time: its base column in the table.
 * Card previews read this one, so what the player is shown never moves with the game's pace.
 */
export function baseScale(tuning: DifficultyTuning | null, layerIndex: number): Scale {
  const base = tuning?.baseLayers[layerIndex];
  return base ? { hp: base.hp, damage: base.damage, count: 1, rate: 1 } : PLAIN;
}

/** The damage factor a BOSS move shows in a preview: the floor's base only. */
export function baseDamageScale(run: Run): number {
  return baseScale(run.difficultyTuning, run.layerIndex).damage;
}

/**
 * The damage factor of a BOSS or elite move when it lands. The crowd's rage growth does not
 * reach the BOSS's own moves: they follow the floor's base only.
 */
export function moveDamageScale(run: Run): number {
  return baseScale(run.difficultyTuning, run.layerIndex).damage;
}

/**
 * The factors for this moment of the run: the floor's base column, grown by how long its
 * crowd has been at the cap.
 *
 * @example
 * const { hp } = difficultyScale(run); // multiply a newly spawned enemy's hit points by hp
 */
export function difficultyScale(run: Run): Scale {
  const tuning = run.difficultyTuning;
  const base = baseScale(tuning, run.layerIndex);
  if (!tuning) return base;
  const seconds = layerTime(run);
  const { minutesAfterCap } = rageProgress(currentLayer(run), seconds);
  const curve = curveAt(tuning.curve[run.layerIndex] ?? [], seconds);
  const level = run.difficulty.level, weights = tuning.adaptive.scaleWeights;
  return {
    hp: base.hp * curve * (1 + tuning.rage.hpPerMinute * minutesAfterCap) * (1 + level * weights.hp),
    damage: base.damage * curve * (1 + tuning.rage.damagePerMinute * minutesAfterCap) * (1 + level * weights.damage),
    count: 1 + level * weights.count,
    rate: 1 + level * weights.rate,
  };
}
