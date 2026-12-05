import { resolveMilestoneAtLevel } from './attributes.mjs';
import { applyDamageToTarget, findTargetsInRange } from './weapons.mjs';

/**
 * Card handler registry (#6): maps handler keys to handler functions.
 * Each handler operates on `run` with context-specific args (entry, ms, stats, etc).
 * Trigger arrays in card-bindings.json reference these keys via on_install, on_levelup, etc.
 */

// on_install / on_levelup handlers — called from cards.mjs applyCardOneShotEffect
export const LEVELUP_HANDLERS = {
  gold_debt(run, entry, ms) {
    run.gold += ms.grant_gold || 100;
    run.debt += ms.incur_debt || 120;
  },
  shield_debt(run, entry, ms) {
    run.player.shield += ms.shield_gain || 30;
    run.debt += ms.incur_debt || 24;
  },
  random_weapon_upgrade(run, entry, ms) {
    const candidates = [...run.ownedCards.values()].filter(
      (o) => o.card.type === 'weapon' && o.level < o.card.maxLevel
    );
    const chosen = run.rng.pick(candidates);
    if (chosen) {
      chosen.level += 1;
    }
  },
  free_weapon_offer(run, entry, ms) {
    for (let i = 0; i < (ms.free_weapon_picks || 1); i++) {
      run.pendingModalQueue.push('free_weapon');
    }
  },
  tuna_speed_bias(run, entry, ms) {
    if (!entry.tunaBias && entry.level >= 3) {
      entry.tunaBias = 'speed';
    }
  },
};

// on_gold_pickup handler — called from economy.mjs addGoldWithDebt
export const GOLD_PICKUP_HANDLERS = {
  gamble(run, entry, ms, stats, scaled) {
    if (run.rng.next() < (ms.double_chance || 0.12)) {
      scaled.value = Math.round(scaled.value * (ms.mult || 2));
    } else if (ms.hp_risk && run.player && run.player.hp > 1 && run.rng.next() < (ms.double_chance || 0.12)) {
      const riskDmg = Math.max(1, Math.round((run.player.maxHp || 100) * ms.hp_risk));
      run.player.hp = Math.max(1, run.player.hp - riskDmg);
    }
  },
};

// on_compute_buffs handlers — called from passives.mjs computePassiveExtraBuffs
export const COMPUTE_BUFFS_HANDLERS = {
  soulcharge(run, entry, ms, extra) {
    const castsPerStack = ms.casts_per_stack || 12;
    const mightPerStack = ms.might_per_stack || 0.01;
    extra.mightPct += Math.floor((run.weaponCastCount || 0) / castsPerStack) * mightPerStack;
  },
};

// on_hit_reaction handlers — called from passives.mjs handlePassiveHitReactions
export const HIT_REACTION_HANDLERS = {
  retaliate(run, entry, ms, state, t, stats) {
    const cd = ms.cooldown || entry.card.playerSpec?.baseCooldown || 6;
    const dmg = Math.round((ms.damage || 26) * (1 + (stats.mightPct || 0)));
    const radius = (ms.radius || 115) * (1 + (stats.areaPct || 0));
    state.nextAt = t + cd;
    for (const { target } of findTargetsInRange(run, run.player.x, run.player.y, radius)) {
      applyDamageToTarget(run, target, dmg, false, stats);
    }
  },
  shieldbreak(run, entry, ms, state, t, stats) {
    const cd = ms.cooldown || entry.card.playerSpec?.baseCooldown || 4;
    const dmg = Math.round((ms.damage || 30) * (1 + (stats.mightPct || 0)));
    const radius = (ms.radius || 110) * (1 + (stats.areaPct || 0));
    state.nextAt = t + cd;
    for (const { target } of findTargetsInRange(run, run.player.x, run.player.y, radius)) {
      applyDamageToTarget(run, target, dmg, false, stats);
    }
  },
};

// on_player_death handler — called from world.mjs player death check
export function tryRevive(run, entry, ms, constants) {
  if (run.reviveUsed) return false;
  run.reviveUsed = true;
  const level = entry.level;
  const levelMs = resolveMilestoneAtLevel(entry.card.playerSpec?.milestones, level) || {};
  const reviveHpPct = levelMs.revive_hp_pct ?? constants.reviveHpPct ?? 0.6;
  const reviveInvulnSec = constants.reviveInvulnSec ?? 1.2;
  run.player.hp = Math.max(1, Math.round((run.stats?.effectiveMaxHp || run.player.maxHp || 100) * reviveHpPct));
  run.player.postHitInvulnUntil = run.clock.t + reviveInvulnSec;
  run.enemies = run.enemies.filter((e) => e.isElite);
  if (levelMs.nuke_on_revive) {
    run.player.shield = Math.max(run.player.shield, run.stats?.shieldMax || 40);
  }
  return true;
}

/**
 * Look up trigger handlers for a given trigger type and cardId.
 * Returns an array of handler functions (may be empty).
 * Reads compiled trigger data from the card entry's playerSpec template.
 */
export function getTriggerHandlers(entry, triggerType) {
  const bindings = entry?.card?.triggers;
  if (!bindings) return [];
  const triggerVal = bindings[triggerType];
  if (!triggerVal) return [];
  if (triggerType === 'on_levelup' || triggerType === 'on_install') {
    const keys = Array.isArray(triggerVal) ? triggerVal : [triggerVal];
    return keys.map((k) => LEVELUP_HANDLERS[k]).filter(Boolean);
  }
  return [];
}

/**
 * Resolve the milestone at a given card level.
 */
export function msOf(entry, ms) { return ms; }
