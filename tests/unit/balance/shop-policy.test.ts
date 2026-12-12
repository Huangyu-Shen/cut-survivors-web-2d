// B4 hard guard: a rich purse must walk the refresh ladder and must keep
// refreshing after the buy budget is spent. The old `usefulLeft` check only
// looked at the shelf, so a full budget never triggered a refresh.
import { describe, expect, it } from 'vitest';
import { MERCHANT_PRICES, REFRESH_PRICES, SLOT_CAPS, allCards, characterById } from '../../../src/content';
import { createRun, refreshRunStats } from '../../../src/game';
import { buildCardStates } from '../../../src/game/cards/runtime';
import { buildRunConfig } from '../../../src/app/run-config';
import { shopVisit, type MerchantRecord } from '../../balance/bot';
import { NEVER_SHOP, SMART_SHOP } from '../../balance/policy';

function richRun() {
  const run = createRun({ character: characterById('sword-precision'), ...buildRunConfig(1) });
  run.gold = 5000;
  return run;
}

function record(): MerchantRecord {
  return { arrivals: 0, purchases: 0, refreshes: 0, heals: 0, deletes: 0, goldSpent: 0, visitIncome: [], soldOut: 0 };
}

/** A run whose attack and support slots are both full of maxed cards. */
function fullDeckRun(gold: number) {
  const run = createRun({ character: characterById('sword-precision'), ...buildRunConfig(1) });
  const book = allCards();
  const attacks = book.filter(card => card.slot === 'attack' && card.id !== run.startingWeapon)
    .slice(0, SLOT_CAPS.attack - 1);
  const supports = book.filter(card => card.slot === 'support').slice(0, SLOT_CAPS.support);
  run.cards.owned.push(...attacks.map(card => card.id), ...supports.map(card => card.id));
  run.cardStates = buildCardStates(run.cards.owned, book);
  for (const state of run.cardStates) state.level = state.card.levels.length - 1;
  refreshRunStats(run);
  run.gold = gold;
  return run;
}

describe('balance bot shop policy', () => {
  it('walks the refresh ladder up with a deep purse', () => {
    const run = richRun();
    const bought = record();
    shopVisit(run, 'shot', { ...SMART_SHOP, maxBuys: 0, maxHeals: 0, refreshReserve: 0 }, bought);
    expect(bought.refreshes).toBe(3);
    expect(run.merchant.refreshCount).toBe(3);
    expect(bought.goldSpent).toBe(REFRESH_PRICES[0]! + REFRESH_PRICES[1]! + REFRESH_PRICES[2]!);
  });

  it('keeps refreshing after filling the buy budget', () => {
    const run = richRun();
    const bought = record();
    shopVisit(run, 'shot', SMART_SHOP, bought);
    expect(bought.purchases).toBeGreaterThan(0);
    expect(bought.refreshes).toBe(3);
    expect(run.merchant.refreshCount).toBe(3);
  });

  it('does nothing when the policy allows nothing', () => {
    const run = richRun();
    const bought = record();
    shopVisit(run, 'shot', NEVER_SHOP, bought);
    expect(bought).toEqual({ arrivals: 0, purchases: 0, refreshes: 0, heals: 0, deletes: 0, goldSpent: 0, visitIncome: [], soldOut: 0 });
  });

  it('pays to remove the weakest card when both slots are full, counted apart from purchases', () => {
    // The support pool holds fewer cards than its slots, so shrink the slots to the pool for this check.
    const support = SLOT_CAPS.support;
    SLOT_CAPS.support = allCards().filter(card => card.slot === 'support').length;
    try { removesWeakest(); } finally { SLOT_CAPS.support = support; }
  });

  function removesWeakest(): void {
    const run = fullDeckRun(300);
    const bought = record();
    shopVisit(run, 'shot', SMART_SHOP, bought);
    expect(bought.deletes).toBe(1);
    // 删卡走的是独立计数，不会被算成 G5 的「每次到访购买数」。
    expect(bought.purchases).toBe(0);
    expect(run.cards.deleted).toHaveLength(1);
    expect(run.cards.owned).not.toContain(run.cards.deleted[0]);
    expect(bought.goldSpent).toBe(MERCHANT_PRICES.deleteBasePrice);
    expect(run.gold).toBe(300 - MERCHANT_PRICES.deleteBasePrice);
  }

  it('never deletes while a slot still has room', () => {
    const run = richRun();
    const bought = record();
    shopVisit(run, 'shot', SMART_SHOP, bought);
    expect(bought.deletes).toBe(0);
  });
});
