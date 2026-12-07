// The single way a summon loses HP (plan U8/KTD7). Enemy contacts and enemy shots queue
// their highest hit per step through queueSummonHit; stepSummonsConsume settles it once in
// Phase 4 through damageSummon, which applies armour, the at-least-one floor and the brief
// post-hit invulnerability. Serves R8.
import type { PendingSummonHit, SummonInstance } from '../world/contracts';
import type { Run } from '../world/run';

/**
 * Applies one hit to a summon. Returns the damage actually dealt, or 0 while the summon
 * is invulnerable. Armour reduces each hit but never below one point.
 */
export function damageSummon(run: Run, summon: SummonInstance, amount: number): number {
  const tuning = run.summonTuning;
  if (!tuning) return 0;
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  if ((summon.invulnLeft ?? 0) > 0) return 0;
  const dealt = Math.max(1, amount - (summon.armor ?? 0));
  summon.hp -= dealt;
  summon.invulnLeft = tuning.invulnSeconds;
  return dealt;
}

/** Queues one incoming hit; only the highest hit per summon this step is kept. */
export function queueSummonHit(run: Run, summon: SummonInstance, amount: number): void {
  if (!Number.isFinite(amount) || amount <= 0) return;
  const hits: PendingSummonHit[] = (run.summonHits ??= []);
  for (const hit of hits) {
    if (hit.summon === summon) {
      if (amount > hit.raw) hit.raw = amount;
      return;
    }
  }
  hits.push({ summon, raw: amount });
}
