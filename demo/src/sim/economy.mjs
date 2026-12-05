import { resolveMilestoneAtLevel } from './attributes.mjs';
import { applyDamageToTarget, forEachTargetInRange, nearestN } from './weapons.mjs';
import { GOLD_PICKUP_HANDLERS } from './card-handlers.mjs';

/**
 * Add picked-up or earned gold while settling any outstanding debt first.
 */
export function addGoldWithDebt(run, amount, { stats = null } = {}) {
  if (!(amount > 0)) return { addedGold: 0, repaid: 0 };
  let scaled = Math.max(1, Math.round(amount * (1 + ((stats?.goldPct ?? 0) + (stats?.rewardPct ?? 0)))));

  // #6: Dispatch on_gold_pickup handlers instead of hardcoding e_gamble.
  const scaledObj = { value: scaled };
  for (const entry of run.ownedCards.values()) {
    const triggers = entry.card.triggers;
    if (!triggers?.on_gold_pickup) continue;
    const ms = resolveMilestoneAtLevel(entry.card.playerSpec?.milestones, entry.level) || {};
    const handler = GOLD_PICKUP_HANDLERS.gamble;
    if (handler && run.rng) {
      handler(run, entry, ms, stats, scaledObj);
    }
  }
  scaled = scaledObj.value;

  if (run.debt > 0) {
    const repaid = Math.min(run.debt, scaled);
    run.debt -= repaid;
    const surplus = scaled - repaid;
    run.gold += surplus;
    return { addedGold: surplus, repaid };
  }
  run.gold += scaled;
  return { addedGold: scaled, repaid: 0 };
}

const ECONOMY_PATTERNS = {
  stillness_mint(run, entry, ms, state, dt, stats, moving) {
    const interval = ms.interval ?? (entry.card.playerSpec?.baseCooldown ?? 5.0);
    if (!moving) {
      state.timer += dt;
      if (state.timer >= interval) {
        state.timer = 0;
        addGoldWithDebt(run, ms.gold_per_tick ?? 2, { stats });
      }
    } else {
      state.timer = 0;
    }
  },
  stride_mint(run, entry, ms, state, dt, stats, moving) {
    const interval = ms.interval ?? (entry.card.playerSpec?.baseCooldown ?? 5.0);
    if (moving) {
      state.timer += dt;
      if (state.timer >= interval) {
        state.timer = 0;
        addGoldWithDebt(run, ms.gold_per_tick ?? 2, { stats });
      }
    }
  },
  debt_clear_buff(run, entry, ms, state, dt) {
    const interval = ms.interval ?? (entry.card.playerSpec?.baseCooldown ?? 10.0);
    state.timer += dt;
    if (state.timer >= interval) {
      state.timer = 0;
      if (run.debt > 0) {
        run.debt = Math.max(0, Math.floor(run.debt * (1 - (ms.repay_pct ?? 0.08))));
      }
      if (run.debt === 0) {
        run.bankerBuffUntil = (run.clock?.t ?? 0) + interval;
        run.bankerBuffPct = ms.buff_pct ?? 0.08;
      }
    }
  },
  gamble_die_roll(run, entry, ms, state, dt, stats) {
    const interval = ms.interval ?? (entry.card.playerSpec?.baseCooldown ?? 9.0);
    state.timer += dt;
    if (state.timer >= interval) {
      state.timer = 0;
      const payout = run.rng.int(ms.min_gold ?? 4, ms.max_gold ?? 12);
      addGoldWithDebt(run, payout, { stats });
    }
  },
  debt_scaled_slash(run, entry, ms, state, dt, stats) {
    const interval = ms.interval ?? (entry.card.playerSpec?.baseCooldown ?? 1.8);
    state.timer += dt;
    if (state.timer >= interval) {
      state.timer = 0;
      const dmg = Math.round(((ms.damage ?? 18) + ((run.debt ?? 0) * (ms.debt_ratio ?? 0.3))) * (1 + (stats.mightPct ?? 0)));
      const radius = (ms.radius ?? 110) * (1 + (stats.areaPct ?? 0));
      forEachTargetInRange(run, run.player.x, run.player.y, radius, (target) => {
        applyDamageToTarget(run, target, dmg, false, stats);
      });
    }
  },
  banknote_rain(run, entry, ms, state, dt, stats) {
    const interval = ms.interval ?? (entry.card.playerSpec?.baseCooldown ?? 2.8);
    state.timer += dt;
    if (state.timer >= interval) {
      state.timer = 0;
      const dmg = Math.round(((ms.damage ?? 16) + ((run.gold ?? 0) * (ms.gold_ratio ?? 0.15))) * (1 + (stats.mightPct ?? 0)));
      const hitCount = ms.count ?? 3;
      const targets = nearestN(run, run.player.x, run.player.y, 260 * (1 + (stats.areaPct ?? 0)), hitCount);
      for (const target of targets) {
        applyDamageToTarget(run, target, dmg, false, stats);
      }
    }
  },
};

/**
 * Step periodic economy card behaviors (minting, debt repayment, debt slash, banknote rain, dice).
 */
export function stepEconomy(run, dt, stats) {
  const moving = Math.hypot(run.player.vx ?? 0, run.player.vy ?? 0) > 1;

  for (const entry of run.ownedCards.values()) {
    const spec = entry.card.playerSpec;
    if (spec?.template !== 'economy' || spec?.dualEconomySummon) continue;
    const handler = ECONOMY_PATTERNS[spec.pattern];
    if (!handler) continue;
    const ms = resolveMilestoneAtLevel(spec.milestones, entry.level) || {};
    let state = run.passiveTriggersState.get(entry.cardId);
    if (!state) {
      state = { timer: 0 };
      run.passiveTriggersState.set(entry.cardId, state);
    }
    handler(run, entry, ms, state, dt, stats, moving);
  }
}
