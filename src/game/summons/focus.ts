// Enemy focus with summon taunt (plan U12, KTD8). An enemy picks the nearest friendly summon
// within aggro radius when its weighted distance beats the hero's, except bosses and bombers,
// which always go for the hero. With no summons on the field this returns the hero before any
// per-enemy work, so a 2000-enemy step pays nothing for the feature. Serves R8, F3.
import type { EnemyInstance } from '../enemies/runtime';
import type { SummonInstance } from '../world/contracts';
import type { Run } from '../world/run';

/** The point an enemy should chase or shoot at this step. */
export function focusOf(run: Run, enemy: EnemyInstance): { x: number; y: number } {
  const player = run.player;
  const tuning = run.summonTuning;
  if (!tuning || run.summons.length === 0 || enemy.boss === true || enemy.ai === 'bomb') return player;
  let best: SummonInstance | null = null;
  let bestScore = Math.hypot(player.x - enemy.x, player.y - enemy.y);
  const aggro2 = tuning.aggroRadius * tuning.aggroRadius;
  for (const summon of run.summons) {
    if (summon.fromCut === true || summon.hp <= 0) continue;
    const dx = summon.x - enemy.x, dy = summon.y - enemy.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > aggro2) continue;
    const score = Math.sqrt(d2) * tuning.tauntWeight;
    // Equal weighted distance: the lower id wins, so the choice is stable regardless of array order.
    if (score < bestScore || (score === bestScore && best !== null && summon.id < best.id)) {
      bestScore = score;
      best = summon;
    }
  }
  return best ?? player;
}
