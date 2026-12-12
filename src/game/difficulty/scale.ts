// The one place that decides how strong the enemies are right now. Spawning, elites, the
// BOSS and its moves all read these factors; nothing else multiplies by a floor's
// strength, so a later change to how hard the game is lands here and nowhere else.
// The numbers arrive as `run.difficultyTuning` (from data/difficulty.json).
import type { DifficultyTuning } from '../../content';
import { levelCorrection } from '../boss/boss1';
import { curveAt } from './curve';
import { rageProgress } from '../layers/spawner';
import { currentLayer, layerTime, type Run } from '../world/run';

/** The hidden adjustment as factors: 1 + level × weight, per stat. All 1 when the run has no tuning. */
function adjustment(run: Run): Scale {
  const tuning = run.difficultyTuning;
  if (!tuning) return PLAIN;
  const level = run.difficulty.level, w = tuning.adaptive.scaleWeights;
  return { hp: 1 + level * w.hp, damage: 1 + level * w.damage, count: 1 + level * w.count, rate: 1 + level * w.rate };
}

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
 * The damage factor of a BOSS or elite move when it lands: the floor's base and the hidden
 * adjustment. The adjustment is frozen once a BOSS fight starts, so a fight's damage never
 * moves with how the player is doing; the crowd's rage growth and the floor curve do not reach it.
 */
export function moveDamageScale(run: Run): number {
  return baseScale(run.difficultyTuning, run.layerIndex).damage * adjustment(run).damage;
}

/** What a BOSS or elite is made of before the adjustment: the stats it starts from and who it faces. */
export interface FoeBuild {
  hp: number;
  /** The level the player counts as. */
  playerLevel: number;
  /** The level the foe is built for. */
  foeLevel: number;
  /** Cards the player has cut that make the foe tougher, and how much tougher each makes it. */
  cuts?: number;
  perCut?: number;
}

/**
 * Starting hit points of a BOSS or elite: its own hit points, times the player-level correction
 * and the cut-card term (together capped by `bossScaleCap`), times the frozen adjustment.
 * Both the BOSS and elites are born through here.
 */
export function foeHp(run: Run, build: FoeBuild): number {
  const tuning = run.difficultyTuning;
  const correction = run.bossScaling ? levelCorrection(build.playerLevel, build.foeLevel, run.bossScaling) : 1;
  const grown = correction * (1 + (build.perCut ?? 0) * (build.cuts ?? 0));
  const capped = tuning ? Math.min(grown, tuning.bossScaleCap) : grown;
  return Math.round(build.hp * capped * adjustment(run).hp);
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
  const adjust = adjustment(run);
  return {
    hp: base.hp * curve * (1 + tuning.rage.hpPerMinute * minutesAfterCap) * adjust.hp,
    damage: base.damage * curve * (1 + tuning.rage.damagePerMinute * minutesAfterCap) * adjust.damage,
    count: adjust.count,
    rate: adjust.rate,
  };
}
