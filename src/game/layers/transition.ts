// Beating a floor's BOSS leads to the next floor: the crowd is cleared, part of the lost
// health comes back, and the clock, cards and gold carry on. The last floor ends the run.
import type { BossDef } from '../../content';
import { createBossState } from '../boss/fight';
import { carryMerchantToNextLayer } from '../loot/merchant';
import { clearHostileArtifacts } from '../summons/hostile';
import type { Run } from '../world/run';

/** True when there is a floor after the current one. */
export function hasNextLayer(run: Run): boolean {
  return run.layerIndex < run.layers.length - 1;
}

/** Moves the run to the next floor. Call only when `hasNextLayer`. */
export function advanceLayer(run: Run, beaten: BossDef): void {
  run.layerIndex += 1;
  run.layerStart = run.t;
  run.phase = 'field';
  run.enemies.enemies.length = 0;
  run.enemies.spawnTimer = 0;
  run.enemies.pendingSplits.length = 0;
  run.enemies.wavesTriggered.clear();
  run.enemies.elitesSpawned.clear();
  run.enemies.elitesCancelled = false;
  run.enemies.eliteWarnings.length = 0;
  run.enemies.rageMiniElitesSpawned = 0;
  // Nothing from the old floor may leak through: enemy shots, hero bullets, warned/persistent
  // hazards, attachments, debuffs and queued requests all belong to the floor that just ended.
  clearHostileArtifacts(run);
  (run.pendingSpawns ??= []).length = 0;
  run.summons.length = 0;
  (run.summonHits ??= []).length = 0;
  run.boss = createBossState(run.boss.defs, run.boss.cards, run.boss.tuning);
  // 换层只重置到访状态；购买/回血/刷新计数整局保留（R9/KTD3）。
  run.merchant = carryMerchantToNextLayer(run.merchant);
  run.telemetry.layerStats.push({ layerIndex: run.layerIndex, enteredAt: run.t });
  const lost = run.player.maxHp - run.player.hp;
  run.player.hp += Math.max(0, lost) * beaten.healShare;
}
