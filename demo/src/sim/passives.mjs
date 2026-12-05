import { resolveMilestoneAtLevel } from './attributes.mjs';
import { applyDamageToTarget, forEachTargetInRange, fireWeaponCard } from './weapons.mjs';
import { COMPUTE_BUFFS_HANDLERS, HIT_REACTION_HANDLERS } from './card-handlers.mjs';

/**
 * Compute dynamic temporary/stacking passive and economy combat buffs for attribute aggregation.
 */
export function computePassiveExtraBuffs(run) {
  const extra = { mightPct: 0, evasionPct: 0 };
  const t = run.clock?.t ?? 0;

  if (run.evadeBurstUntil && t < run.evadeBurstUntil) {
    extra.evasionPct += run.evadeBurstPct ?? 0;
  }
  if (run.bankerBuffUntil && t < run.bankerBuffUntil) {
    extra.mightPct += run.bankerBuffPct ?? 0;
  }

  // #6: Dispatch on_compute_buffs handlers instead of hardcoding p_soulcharge.
  for (const entry of run.ownedCards.values()) {
    const triggers = entry.card.triggers;
    if (!triggers?.on_compute_buffs) continue;
    const ms = resolveMilestoneAtLevel(entry.card.playerSpec?.milestones, entry.level) || {};
    COMPUTE_BUFFS_HANDLERS.soulcharge(run, entry, ms, extra);
  }
  return extra;
}

const PASSIVE_TICK_PATTERNS = {
  all_weapons_burst(run, entry, ms, state, t, stats, constants, inputState) {
    state.nextAt = t + (ms.trigger_interval_sec ?? (entry.card.playerSpec?.baseCooldown ?? 35));
    const budget = { frameTriggers: 0, perEntityLastHit: new Map() };
    for (const weaponEntry of run.ownedCards.values()) {
      if (weaponEntry.card.type === 'weapon') {
        fireWeaponCard(run, weaponEntry, stats, constants, inputState, budget);
      }
    }
  },
  periodic_shield(run, entry, ms, state, t, stats) {
    state.nextAt = t + (ms.interval ?? (entry.card.playerSpec?.baseCooldown ?? 18));
    run.player.shield = Math.min(stats.shieldMax + 80, run.player.shield + (ms.shield_grant ?? 18));
  },
  meditation_heal(run, entry, ms, state, t, stats) {
    state.nextAt = t + (ms.interval ?? (entry.card.playerSpec?.baseCooldown ?? 12));
    run.player.hp = Math.min(stats.effectiveMaxHp, run.player.hp + (ms.heal_amount ?? 15));
    if (ms.damage && ms.radius) {
      const dmg = Math.round(ms.damage * (1 + (stats.mightPct ?? 0)));
      forEachTargetInRange(run, run.player.x, run.player.y, ms.radius, (target) => {
        applyDamageToTarget(run, target, dmg, false, stats);
      });
    }
  },
  blood_to_shield(run, entry, ms, state, t, stats) {
    state.nextAt = t + (ms.interval ?? (entry.card.playerSpec?.baseCooldown ?? 20));
    const hpCost = Math.floor(run.player.hp * (ms.hp_pct ?? 0.1));
    if (run.player.hp - hpCost >= 1) {
      run.player.hp -= hpCost;
      const grant = Math.round((stats.shieldMax ?? 40) * (ms.shield_pct ?? 1));
      run.player.shield = Math.max(run.player.shield, grant);
    }
  },
  summon_regen(run, entry, ms, state, t) {
    state.nextAt = t + (ms.interval ?? (entry.card.playerSpec?.baseCooldown ?? 1.0));
    for (const s of run.summons) {
      s.hp = Math.min(s.maxHp, s.hp + (ms.summon_heal ?? 30));
    }
  },
  evade_phase(run, entry, ms, state, t) {
    state.nextAt = t + (ms.interval ?? (entry.card.playerSpec?.baseCooldown ?? 14));
    run.evadeBurstUntil = t + (ms.duration ?? 4);
    run.evadeBurstPct = ms.evasion_burst ?? 0.45;
  },
};

/**
 * Step periodic passive triggers, regeneration, slow auras, shields, and evasion phase bursts.
 */
export function stepPassives(run, dt, stats, constants, { inputState = null } = {}) {
  const t = run.clock.t;

  if (stats.regenPerSec > 0 && run.player.hp < stats.effectiveMaxHp) {
    run.player.hp = Math.min(stats.effectiveMaxHp, run.player.hp + stats.regenPerSec * dt);
  }

  if (stats.slowAuraPct > 0 && stats.slowAuraRadius > 0) {
    const slowDur = (constants.areaTickIntervalSec ?? 0.5) * 0.5;
    forEachTargetInRange(run, run.player.x, run.player.y, stats.slowAuraRadius, (target) => {
      target.slowUntil = Math.max(target.slowUntil ?? 0, t + slowDur);
      target.slowFactor = Math.max(target.slowFactor ?? 0, stats.slowAuraPct);
    });
  }

  for (const entry of run.ownedCards.values()) {
    const spec = entry.card.playerSpec;
    if (spec?.template !== 'passive_trigger') continue;
    const handler = PASSIVE_TICK_PATTERNS[spec.pattern];
    if (!handler) continue;
    const ms = resolveMilestoneAtLevel(spec.milestones, entry.level) || {};
    const interval = ms.trigger_interval_sec ?? (ms.interval ?? (spec.baseCooldown ?? 12));
    let state = run.passiveTriggersState.get(entry.cardId);
    if (!state) {
      state = { nextAt: t + interval };
      run.passiveTriggersState.set(entry.cardId, state);
    }
    if (t >= state.nextAt) {
      handler(run, entry, ms, state, t, stats, constants, inputState);
    }
  }
}

/**
 * Trigger reactive shockwaves when the player takes damage (p_retaliate) or loses shield (p_shieldbreak).
 * #6: Dispatches via trigger registry from card-bindings.json on_hit_reaction entries.
 */
export function handlePassiveHitReactions(run, hitResult, stats) {
  if (!hitResult || (!hitResult.tookDamage && !hitResult.shieldBroken)) return;
  const t = run.clock.t;

  for (const entry of run.ownedCards.values()) {
    const triggers = entry.card.triggers;
    if (!triggers?.on_hit_reaction) continue;
    const reactionType = triggers.on_hit_reaction;
    const isActive = reactionType === 'tookDamage' ? hitResult.tookDamage
                  : reactionType === 'shieldBroken' ? hitResult.shieldBroken : false;
    if (!isActive) continue;
    const ms = resolveMilestoneAtLevel(entry.card.playerSpec?.milestones, entry.level) || {};
    let state = run.passiveTriggersState.get(entry.cardId);
    if (!state) {
      state = { nextAt: 0 };
      run.passiveTriggersState.set(entry.cardId, state);
    }
    if (t < state.nextAt) continue;
    const handlerKey = reactionType === 'tookDamage' ? 'retaliate' : 'shieldbreak';
    const handler = HIT_REACTION_HANDLERS[handlerKey];
    if (handler) handler(run, entry, ms, state, t, stats);
  }
}
