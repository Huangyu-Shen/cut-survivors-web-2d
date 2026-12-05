import { installCard } from './cards.mjs';
import { getEligibleLevelUpCards } from './upgrade.mjs';

/**
 * Compute merchant card price using tier baseline C=40/B=60/A=90/S=140 and owned formula P*(1 + 0.5*lvl).
 */
export function getMerchantCardPrice(run, card, constants) {
  const tierPrices = constants.merchantTierPrices || { C: 40, B: 60, A: 90, S: 140 };
  const base = tierPrices[card.tier] ?? 60;
  const owned = run.ownedCards.get(card.id);
  const lvl = owned ? owned.level : 0;
  const factor = constants.merchantOwnedLevelFactor ?? 0.5;
  return Math.round(base * (1 + factor * lvl));
}

function buildMerchantOffers(run, allCards, constants) {
  const eligible = getEligibleLevelUpCards(run, allCards);
  return run.rng.shuffle(eligible).slice(0, 3).map((card) => ({
    card,
    price: getMerchantCardPrice(run, card, constants),
    sold: false,
  }));
}

/**
 * Spawn/expire timed per-layer merchant visits (75/210/330s) and dismiss immediately on BOSS_ACTIVE.
 */
export function stepMerchantSchedule(run, layerDef, constants, allCards) {
  if (run.phase === 'BOSS_ACTIVE') {
    run.merchant = null;
    return;
  }

  run.merchantVisitedMarks = run.merchantVisitedMarks || new Set();
  const schedule = layerDef.merchantScheduleSec || [75, 210, 330];
  const lt = run.clock.layerT;

  if (run.merchant && run.clock.t >= run.merchant.expireAt) {
    run.merchant = null;
  }

  for (const sec of schedule) {
    const key = `${run.layerIndex}_${sec}`;
    if (!run.merchantVisitedMarks.has(key) && lt >= sec) {
      run.merchantVisitedMarks.add(key);
      const ang = run.rng.range(0, Math.PI * 2);
      run.merchant = {
        x: run.player.x + Math.cos(ang) * 260,
        y: run.player.y + Math.sin(ang) * 220,
        expireAt: run.clock.t + (constants.merchantDurationSec ?? 45),
        offers: buildMerchantOffers(run, allCards, constants),
      };
    }
  }
}

/**
 * Check whether the player is currently within merchant interaction radius.
 */
export function isPlayerNearMerchant(run, constants) {
  if (!run.merchant || run.phase !== 'RUN') return false;
  const radius = constants.merchantInteractRadius ?? 110;
  return Math.hypot(run.player.x - run.merchant.x, run.player.y - run.merchant.y) <= radius;
}

/**
 * Return active merchant state when interacting (preserves shelf state within the same 45s window).
 */
export function interactWithMerchant(run, constants) {
  if (!isPlayerNearMerchant(run, constants)) return null;
  return run.merchant;
}

/**
 * Buy a card slot at index 0..2 from the merchant shelf without closing the counter.
 */
export function buyMerchantCard(run, slotIndex) {
  const m = run.merchant;
  if (!m || !m.offers[slotIndex]) return { ok: false, reasonZh: '商品不存在' };
  const offer = m.offers[slotIndex];
  if (offer.sold) return { ok: false, reasonZh: '已售罄' };
  if (run.gold < offer.price) return { ok: false, reasonZh: '金币不足' };

  run.gold -= offer.price;
  offer.sold = true;
  installCard(run, offer.card);
  return { ok: true, offer };
}

/**
 * Buy 15% max-HP heal for 50 gold; blocked when player HP is already full.
 */
export function buyMerchantHeal(run, constants, maxHpOverride = null) {
  const maxHp = maxHpOverride ?? run.player.maxHp;
  if (run.player.hp >= maxHp) {
    return { ok: false, reasonZh: '生命已满，无需购买' };
  }
  const cost = constants.merchantHealCost ?? 50;
  if (run.gold < cost) {
    return { ok: false, reasonZh: '金币不足' };
  }
  run.gold -= cost;
  const amount = Math.max(1, Math.round(maxHp * (constants.merchantHealPct ?? 0.15)));
  run.player.hp = Math.min(maxHp, run.player.hp + amount);
  return { ok: true, amount };
}

/**
 * Refresh the merchant shelf for 25 gold, generating 3 fresh un-sold card slots.
 */
export function refreshMerchantShelf(run, allCards, constants) {
  if (!run.merchant) return { ok: false, reasonZh: '商人已离开' };
  const cost = constants.merchantRefreshCost ?? 25;
  if (run.gold < cost) return { ok: false, reasonZh: '金币不足' };
  run.gold -= cost;
  run.merchant.offers = buildMerchantOffers(run, allCards, constants);
  return { ok: true, offers: run.merchant.offers };
}
