/**
 * Compute XP required to advance from current level (40 * 1.15^(level - 1)).
 */
export function xpRequiredForLevel(level, constants) {
  const base = constants.xpCurve?.base ?? 40;
  const growth = constants.xpCurve?.growth ?? 1.15;
  return Math.round(base * Math.pow(growth, Math.max(0, level - 1)));
}

/**
 * Grant XP, resolve serial level-ups, and enqueue levelup modals without dropping overflow XP.
 */
export function grantXp(run, amount, constants, growthPct = 0) {
  if (!(amount > 0)) return 0;
  const gained = Math.max(1, Math.round(amount * (1 + growthPct)));
  run.player.xp += gained;
  let levelsGained = 0;

  while (run.player.xp >= run.player.xpNext) {
    run.player.xp -= run.player.xpNext;
    run.player.level += 1;
    run.player.xpNext = xpRequiredForLevel(run.player.level, constants);
    run.pendingModalQueue.push('levelup');
    levelsGained += 1;
  }
  return levelsGained;
}

/**
 * List cards eligible for offers (active, not cut, and below maxLevel) from a source pool.
 */
export function getEligibleLevelUpCards(run, sourceCards = run.cardPool) {
  return sourceCards.filter((card) => {
    if (run.cutCardIds.has(card.id)) return false;
    const owned = run.ownedCards.get(card.id);
    if (owned && owned.level >= card.maxLevel) return false;
    return true;
  });
}

/**
 * Roll up to 3 level-up offers guaranteeing at least 1 owned upgradeable card when available.
 */
export function rollLevelUpOffers(run, { excludeIds = new Set() } = {}) {
  const eligible = getEligibleLevelUpCards(run);
  if (eligible.length === 0) return [];

  const upgradeableOwned = eligible.filter((c) => run.ownedCards.has(c.id));
  const chosen = [];
  const chosenIds = new Set();

  if (upgradeableOwned.length > 0) {
    const ownedFresh = upgradeableOwned.filter((c) => !excludeIds.has(c.id));
    const guaranteed = run.rng.pick(ownedFresh.length > 0 ? ownedFresh : upgradeableOwned);
    if (guaranteed) {
      chosen.push(guaranteed);
      chosenIds.add(guaranteed.id);
    }
  }

  const remainingFresh = run.rng.shuffle(eligible.filter((c) => !chosenIds.has(c.id) && !excludeIds.has(c.id)));
  for (const c of remainingFresh) {
    if (chosen.length >= 3) break;
    chosen.push(c);
    chosenIds.add(c.id);
  }

  if (chosen.length < 3) {
    const fallback = run.rng.shuffle(eligible.filter((c) => !chosenIds.has(c.id)));
    for (const c of fallback) {
      if (chosen.length >= 3) break;
      chosen.push(c);
      chosenIds.add(c.id);
    }
  }

  run.rerollCountThisModal = run.rerollCountThisModal ?? 0;
  return chosen;
}

/**
 * Compute cost of the next reroll (20 + 10 * modalRerollCount) with cap of maxRerollsPerModal (default 3).
 */
export function getNextRerollCost(run, constants) {
  const modalCount = run.rerollCountThisModal ?? 0;
  const cap = constants?.maxRerollsPerModal ?? 3;
  if (modalCount >= cap) return null;
  return (constants.rerollBaseCost ?? 20) + (constants.rerollCostStep ?? 10) * modalCount;
}

/**
 * Spend escalating gold to refresh the current 3 level-up offers (max 3 times per level-up).
 */
export function rerollOffers(run, { constants, currentOffers = [] }) {
  const cost = getNextRerollCost(run, constants);
  if (cost === null) {
    return { ok: false, reason: 'reroll_cap', cost: null, offers: currentOffers };
  }
  if (run.gold < cost) {
    return { ok: false, reason: 'insufficient_gold', cost, offers: currentOffers };
  }
  run.gold -= cost;
  run.rerollCountThisModal = (run.rerollCountThisModal ?? 0) + 1;
  const excludeIds = new Set(currentOffers.map((c) => c.id));
  const offers = rollLevelUpOffers(run, { excludeIds });
  return { ok: true, cost, offers };
}

/**
 * Roll up to 3 offensive weapon/summon cards for zero-offense safety recovery or supply chest picks.
 */
export function rollFreeWeaponOffers(run) {
  const candidates = getEligibleLevelUpCards(run).filter(
    (c) => c.type === 'weapon' || c.type === 'summon'
  );
  return run.rng.shuffle(candidates).slice(0, 3);
}
