import { addGoldWithDebt } from './economy.mjs';

/**
 * Compute early-kill, cut-card, economy-cut, and banked-hen gold bounties on BOSS defeat.
 */
export function computeBossKillBounty(run, { summonSec, constants }) {
  const frenzySec = constants.frenzyStartSec || 420;
  const progress = Math.min(1, Math.max(0, summonSec / frenzySec));
  const earlyMult =
    (constants.earlyBountyMaxMult || 2.0) -
    progress * ((constants.earlyBountyMaxMult || 2.0) - (constants.earlyBountyMinMult || 1.0));
  const earlyBounty = Math.round((constants.earlyBountyBase || 45) * earlyMult);

  const cutCount = run.cutsHistory.length;
  const cutBounty = cutCount * (constants.cutBountyPerCard || 15);
  const econCuts = run.cutsHistory.filter((c) => c.isEconomyBounty).length;
  const econBounty = econCuts * (constants.econCutBountyPerCard ?? 20);

  let henBanked = 0;
  for (const s of run.summons) {
    if (s.bankedGold > 0) {
      henBanked += s.bankedGold;
      s.bankedGold = 0;
    }
  }

  return {
    earlyBounty,
    cutBounty,
    econBounty,
    henBanked,
    total: earlyBounty + cutBounty + econBounty + henBanked,
  };
}

/**
 * Award BOSS defeat bounty through debt-first economy settlement.
 */
export function awardBossBounty(run, stats, { summonSec, constants }) {
  const breakdown = computeBossKillBounty(run, { summonSec, constants });
  addGoldWithDebt(run, breakdown.total, { stats });
  run.bountyEarnedTotal += breakdown.total;
  return breakdown;
}
