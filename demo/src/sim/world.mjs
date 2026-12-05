import { stepClock } from './clock.mjs';
import { advanceToNextLayer, recordLayerTime } from './state.mjs';
import { computeMoveVector } from './input.mjs';
import { computeAttributes, setEnemies } from './attributes.mjs';
import { movePlayer, resolvePlayerHits } from './player.mjs';
import { stepWeapons } from './weapons.mjs';
import { stepSummons } from './summons.mjs';
import { stepPassives, computePassiveExtraBuffs, handlePassiveHitReactions } from './passives.mjs';
import { stepEconomy } from './economy.mjs';
import { stepEnemies } from './enemies.mjs';
import { stepSpawner } from './spawner.mjs';
import { stepPickups, vacuumAllGroundPickups } from './pickups.mjs';
import { stepMerchantSchedule } from './merchant.mjs';
import { ensurePortalSpawned, resolveInteractAction } from './portal.mjs';
import { stepBoss } from './boss.mjs';
import { awardBossBounty } from './bounty.mjs';
import { tryRevive } from './card-handlers.mjs';

/**
 * Combine temporary passive buffs with the permanent bonuses earned from cutting cards.
 */
export function computeRunExtraBuffs(run) {
  const buffs = computePassiveExtraBuffs(run);
  for (const [key, value] of Object.entries(run.cutElixirBuff || {})) {
    buffs[key] = (buffs[key] ?? 0) + value;
  }
  return buffs;
}

/**
 * Advance one deterministic fixed-step tick: movement, portal/frenzy priority, combat, pickups, and death arbitration.
 */
export function stepWorld(run, inputState, data, options = {}, rawDt = 1 / 60, statsOverride = null) {
  const { constants, enemiesData, layersData, cardsData } = data;
  if (run.phase !== 'RUN' && run.phase !== 'BOSS_ACTIVE') {
    return { stepped: false, event: null };
  }
  if (run.pauseManager.isPaused()) {
    return { stepped: false, event: 'paused' };
  }

  const dt = stepClock(run.clock, rawDt, constants.maxDt ?? 0.05);
  if (dt <= 0) return { stepped: false, event: null };

  const layerDef = layersData.layers[run.layerIndex - 1] || layersData.layers[0];
  const extraBuffs = computeRunExtraBuffs(run);
  const stats = statsOverride || computeAttributes(run.player.baseStats, run.ownedCards.values(), constants, extraBuffs);
  run.player.maxHp = stats.effectiveMaxHp;
  if (run.player.hp > run.player.maxHp) run.player.hp = run.player.maxHp;
  // 渲染层画环绕武器时要用和判定相同的属性
  run.orbitStats = { areaPct: stats.areaPct, amountBonus: stats.amountBonus };

  const moveVec = computeMoveVector(inputState, {
    holdMouseMove: options.holdMouseMove ?? constants.holdMouseMoveDefault,
    mouseDeadzonePx: constants.mouseDeadzonePx ?? 20,
    pauseManager: run.pauseManager,
  });
  movePlayer(run.player, moveVec, dt, stats);

  if (run.phase === 'RUN') {
    ensurePortalSpawned(run, constants);
  }

  if (options.interactPressed) {
    resolveInteractAction({
      run,
      constants,
      enemiesData,
      layersData,
      actionType: options.interactType || 'auto',
    });
  }

  stepSpawner(run, dt, layerDef, enemiesData, constants, stats);
  stepMerchantSchedule(run, layerDef, constants, cardsData.cards);

  stepWeapons(run, dt, stats, constants, inputState);
  stepSummons(run, dt, stats, constants);
  stepPassives(run, dt, stats, constants, { inputState });
  stepEconomy(run, dt, stats);

  stepEnemies(run, dt, constants, { layerDef, enemiesData, stats });
  if (run.phase === 'BOSS_ACTIVE' && run.boss) {
    stepBoss(run, dt, constants);
  }
  stepPickups(run, dt, stats, constants);

  const hitResult = resolvePlayerHits(run.player, run.clock.t, stats, run.rng, constants);
  handlePassiveHitReactions(run, hitResult, stats);

  // Mutual kill rule (#13): check BOSS death FIRST, then player death.
  // If both die same tick: award BOSS bounty + advance layer, then check player death (may trigger settlement next tick or same tick).
  if (run.phase === 'BOSS_ACTIVE' && run.boss && run.boss.hp <= 0) {
    awardBossBounty(run, stats, { summonSec: run.boss.summonedAtLayerT ?? run.clock.layerT, constants });
    setEnemies(run, []);
    run.enemyProjectiles = [];
    run.boss = null;
    vacuumAllGroundPickups(run, stats, constants);

    if (run.layerIndex < layersData.layers.length) {
      const missingHp = Math.max(0, stats.effectiveMaxHp - run.player.hp);
      run.player.hp = Math.min(
        stats.effectiveMaxHp,
        run.player.hp + Math.round(missingHp * (constants.crossLayerHealMissingPct ?? 0.5))
      );
      const nextLayerDef = layersData.layers[run.layerIndex];
      advanceToNextLayer(run, nextLayerDef, constants);
      return { stepped: true, event: 'LAYER_CLEAR' };
    }

    run.phase = 'WON';
    recordLayerTime(run);
    return { stepped: true, event: 'WON' };
  }

  // Player death check (#13): AFTER BOSS death block so mutual kill awards BOSS bounty first.
  if (run.player.hp <= 0) {
    // #6: Iterate on_player_death trigger cards instead of hardcoding p_revive.
    let revived = false;
    for (const entry of run.ownedCards.values()) {
      if (!entry.card.triggers?.on_player_death) continue;
      if (tryRevive(run, entry, null, constants)) {
        revived = true;
        break;
      }
    }
    if (!revived) {
      run.phase = 'LOST';
      recordLayerTime(run);
      run.lastDeathSummary = buildDeathSummary(run);
      return { stepped: true, event: 'LOST' };
    }
  }

  return { stepped: true, event: null };
}

function buildDeathSummary(run) {
  const hit = run.player.lastHitInfo || {};
  const recentCut = run.cutsHistory[run.cutsHistory.length - 1] || null;
  return {
    layerIndex: run.layerIndex,
    elapsedLayerSec: run.clock.layerT,
    phaseAtDeath: run.boss ? 'BOSS_ACTIVE' : 'RUN',
    killer: hit.killer || '未知敌人',
    damageSource: hit.damageSource || 'contact',
    sourceCard: hit.sourceCard || null,
    cutIndex: hit.cutIndex || null,
    mutualKill: run.mutualKill,
    recentCutCardNameZh: recentCut?.nameZh || null,
  };
}
