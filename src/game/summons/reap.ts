// Summon exit (plan U8, AE4). A summon that dies or runs out of time leaves without a kill,
// kill event or pickup; only a friendly s_firefly-style row (splitCount > 0) splits once.
// Children are born with splitDone set, so they never split again. Serves R8, R9, AE4.
import { enqueueSpawn } from '../combat/spawns';
import type { SummonInstance } from '../world/contracts';
import type { Run } from '../world/run';
import { summonRequests, type SummonPoint } from './deploy';

/**
 * Splits one departing summon into `splitCount` children, at most once.
 * Hostile (fromCut) summons and already-split units leave silently.
 */
export function splitOnExit(run: Run, summon: SummonInstance): void {
  const tuning = run.summonTuning;
  const row = summon.row;
  const splitCount = row?.splitCount ?? 0;
  if (!tuning || !row || splitCount <= 0) return;
  if (summon.fromCut === true || summon.splitDone === true) return;
  summon.splitDone = true;
  const share = tuning.splitChildShare;
  const points: SummonPoint[] = [];
  for (let i = 0; i < splitCount; i++) {
    points.push({
      x: summon.x,
      y: summon.y,
      facing: summon.facing + (Math.PI * 2 * i) / splitCount,
    });
  }
  for (const request of summonRequests(run, summon.cardId, summon.source, row, points, {
    hp: summon.maxHp * share,
    damage: summon.damage * share,
    maxTime: summon.maxTime * share,
    speed: summon.speed,
    armor: summon.armor,
    splitDone: true,
  })) {
    enqueueSpawn(run, request);
  }
}

/** Phase 5: removes every dead or expired summon; nothing here touches kills or loot. */
export function reapSummons(run: Run): void {
  const list = run.summons;
  for (let i = list.length - 1; i >= 0; i--) {
    const summon = list[i]!;
    if (summon.fromCut) continue; // hostile attachments are reaped by syncHostileSummons
    if (summon.hp > 0 && summon.timeLeft > 0) continue;
    splitOnExit(run, summon);
    list[i] = list[list.length - 1]!;
    list.pop();
  }
}
