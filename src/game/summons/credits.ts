// Summon budget and the p_leftover credits (plan U9, AS2). summonRoom is the shared
// cap check for card deployment and credit spending; spendSummonCredits turns each
// credit into one小鬼 of the held bomber-archetype card during Phase 1. Serves R7.
import { enqueueSpawn } from '../combat/spawns';
import type { Run } from '../world/run';
import { classify } from './archetypes';
import { summonRequests, type SummonPoint } from './deploy';

/** Free slots for `kind`: the tighter of the total and per-kind caps, counting queued spawns. */
export function summonRoom(run: Run, kind: string): number {
  const tuning = run.summonTuning;
  if (!tuning) return 0;
  let total = 0;
  let same = 0;
  for (const s of run.summons) {
    if (s.fromCut) continue;
    total += 1;
    if (s.kind === kind) same += 1;
  }
  for (const queued of run.pendingSpawns ?? []) {
    if (queued.kind !== 'summon' || queued.owner !== 'hero') continue;
    total += 1;
    if (queued.cardId === kind) same += 1;
  }
  return Math.max(0, Math.min(tuning.maxTotal - total, tuning.maxPerKind - same));
}

/** Points on the deployment ring around the hero, one per summon, evenly spread. */
export function ringPoints(run: Run, count: number): SummonPoint[] {
  const tuning = run.summonTuning;
  if (!tuning || count <= 0) return [];
  const points: SummonPoint[] = [];
  for (let i = 0; i < count; i++) {
    const facing = run.player.facing + (Math.PI * 2 * i) / count;
    points.push({
      x: run.player.x + Math.cos(facing) * tuning.spawnRing,
      y: run.player.y + Math.sin(facing) * tuning.spawnRing,
      facing,
    });
  }
  return points;
}

/**
 * Phase 1: converts waiting p_leftover credits into小鬼 of the held bomber card.
 * Credits stay when the card is not held or every slot is full (AS2).
 */
export function spendSummonCredits(run: Run): void {
  const tuning = run.summonTuning;
  if (!tuning || run.summonCredits <= 0) return;
  const bomber = run.cardStates.find(state => state.card.template === 'summon' && classify(state.card.levels[state.level]!) === 'bomber');
  if (!bomber) return;
  const room = summonRoom(run, bomber.card.id);
  const count = Math.min(run.summonCredits, room);
  if (count <= 0) return;
  const row = bomber.card.levels[bomber.level]!;
  for (const request of summonRequests(run, bomber.card.id, bomber.source, row, ringPoints(run, count))) {
    enqueueSpawn(run, request);
  }
  run.summonCredits -= count;
}
