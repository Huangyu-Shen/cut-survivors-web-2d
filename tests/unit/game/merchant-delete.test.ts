// 商人付费删卡（R2/KTD2）：真实 Run 上的原语级结算——扣金、离组、独立排除集，
// 删掉的卡不再出现在货架、升级页（含精英奖励的同一池）与悟道目标里。
import { describe, expect, it } from 'vitest';
import { createRun, refreshRunStats, type Run } from '../../../src/game/world/run';
import { buildCardStates } from '../../../src/game/cards/runtime';
import {
  buildShelf, buyDelete, canDelete, createMerchantState, deleteCandidates, deletePrice, shelfBook,
} from '../../../src/game/loot/merchant';
import { buildOfferPool } from '../../../src/game/cards/pool';
import { curveValue } from '../../../src/game/loot/pickups';
import { advanceLayer } from '../../../src/game/layers/transition';
import { MERCHANT, MERCHANT_PRICES, SLOT_CAPS } from '../../../src/content/constants';
import { BOSSES, allCards, characterById, LAYERS, XP_CURVE } from '../../../src/content';

const BOOK = allCards();
const STARTING = characterById('sword-precision').startingWeapon;
/** 删卡候选里会出现的两张演示卡：一张攻击、一张辅助。 */
const SPARE = ['w_volley', 'p_greed'];

function deckRun(extra: readonly string[] = SPARE): Run {
  const run = createRun({
    character: characterById('sword-precision'),
    layers: LAYERS,
    seed: 42,
    xpCurve: XP_CURVE,
    cards: BOOK,
    merchantPrices: MERCHANT_PRICES,
    merchantPlan: MERCHANT,
  });
  run.cards.owned.push(...extra);
  run.cardStates = buildCardStates(run.cards.owned, BOOK);
  refreshRunStats(run);
  return run;
}

/** 一笔价格折合当时多少分钟收入。 */
const minutes = (price: number, t: number): number => price / curveValue(MERCHANT_PRICES.incomeReference, t);

describe('U2: paid removal settles like a real purchase', () => {
  it('deducts the price, leaves the deck and joins the deleted set, sealed untouched', () => {
    const run = deckRun();
    const state = run.merchant;
    run.gold = 5000;
    const price = deletePrice(run, state);
    const statesBefore = run.cardStates.length;

    expect(buyDelete(run, state, 'w_volley', price)).toBe(true);
    expect(run.gold).toBe(5000 - price);
    expect(run.cardStates.length).toBe(statesBefore - 1);
    expect(run.cards.owned.includes('w_volley')).toBe(false);
    expect(run.cards.deleted).toEqual(['w_volley']);
    expect(run.cards.sealed).toEqual([]);
    expect(state.deletes).toBe(1);
    // 删卡不算买卡：共用的购买涨价计数不动。
    expect(state.cardPurchases).toBe(0);
  });

  it('refuses when the purse is short and changes nothing', () => {
    const run = deckRun();
    const state = run.merchant;
    const price = deletePrice(run, state);
    run.gold = price - 1;
    const statesBefore = run.cardStates.length;

    expect(buyDelete(run, state, 'w_volley', price)).toBe(false);
    expect(run.gold).toBe(price - 1);
    expect(run.cardStates.length).toBe(statesBefore);
    expect(run.cards.owned.includes('w_volley')).toBe(true);
    expect(run.cards.deleted).toEqual([]);
    expect(state.deletes).toBe(0);
  });

  it('never offers the starting weapon or a sealed card as a candidate', () => {
    const run = deckRun();
    run.cards.sealed.push('p_greed');

    expect(canDelete(run, STARTING)).toBe(false);
    expect(canDelete(run, 'p_greed')).toBe(false);
    const ids = deleteCandidates(run).map(card => card.id);
    expect(ids).not.toContain(STARTING);
    expect(ids).not.toContain('p_greed');
    expect(ids).toContain('w_volley');
    run.gold = 100000;
    expect(buyDelete(run, run.merchant, STARTING, deletePrice(run, run.merchant))).toBe(false);
    expect(buyDelete(run, run.merchant, 'p_greed', deletePrice(run, run.merchant))).toBe(false);
  });
});

describe('U2: a deleted card stays gone', () => {
  it('drops out of the offer pool, the shelf book and the candidates', () => {
    const run = deckRun(['w_volley']);
    run.gold = 100000;
    expect(buyDelete(run, run.merchant, 'w_volley', deletePrice(run, run.merchant))).toBe(true);

    const pool = buildOfferPool(run, SLOT_CAPS, BOOK);
    expect(pool.availableNewCards.some(card => card.id === 'w_volley')).toBe(false);
    expect(pool.availableUpgrades.some(card => card.id === 'w_volley')).toBe(false);
    expect(shelfBook(run, BOOK).some(card => card.id === 'w_volley')).toBe(false);
    expect(buildShelf(run, run.merchant, shelfBook(run, BOOK), SLOT_CAPS).cards.some(card => card.id === 'w_volley')).toBe(false);
    expect(deleteCandidates(run).some(card => card.id === 'w_volley')).toBe(false);
    // 悟道补级目标读的是 cardStates，删掉的卡不在其中。
    expect(run.cardStates.some(state => state.card.id === 'w_volley')).toBe(false);
  });

  it('survives a floor change while the removal counter keeps its place', () => {
    const run = deckRun(['w_volley']);
    run.gold = 100000;
    buyDelete(run, run.merchant, 'w_volley', deletePrice(run, run.merchant));
    const deletes = run.merchant.deletes;

    advanceLayer(run, BOSSES[0]!);
    expect(run.cards.deleted).toEqual(['w_volley']);
    expect(run.merchant.deletes).toBe(deletes);
    expect(deleteCandidates(run).some(card => card.id === 'w_volley')).toBe(false);
  });
});

describe('U2: removal price', () => {
  it('starts one step above a card and stays inside the 2-4 minute band after the cap', () => {
    const run = deckRun(['w_volley', 'p_greed']);
    run.gold = 100000;
    const state = run.merchant;
    const cardPriceFloor = MERCHANT_PRICES.cardBasePriceUpgrade * MERCHANT_PRICES.purchasePremium ** MERCHANT_PRICES.premiumCapCount;

    const first = deletePrice(run, state);
    expect(minutes(first, run.t)).toBeGreaterThanOrEqual(3);
    expect(first).toBeGreaterThan(cardPriceFloor);

    buyDelete(run, state, 'w_volley', first);
    const second = deletePrice(run, state);
    expect(second).toBe(Math.round(MERCHANT_PRICES.deleteBasePrice * MERCHANT_PRICES.deletePremium));
    buyDelete(run, state, 'p_greed', second);
    const capped = deletePrice(run, state);
    expect(state.deletes).toBe(2);
    expect(capped).toBe(Math.round(MERCHANT_PRICES.deleteBasePrice * MERCHANT_PRICES.deletePremium ** MERCHANT_PRICES.premiumCapCount));
    // 封顶之后任意次删卡都不越过 4 分钟收入，且仍贵于封顶后的单卡价。
    expect(minutes(capped, run.t)).toBeLessThanOrEqual(4);
    expect(capped).toBeGreaterThan(cardPriceFloor);
    state.deletes = 9;
    expect(deletePrice(run, state)).toBe(capped);
  });

  it('follows the reference income curve like every other price', () => {
    const run = deckRun();
    const state = createMerchantState();
    const fresh = createRun({
      character: characterById('sword-precision'),
      layers: LAYERS,
      seed: 7,
      xpCurve: XP_CURVE,
      cards: BOOK,
      merchantPrices: MERCHANT_PRICES,
    });
    fresh.clock.elapsed = 600;
    const early = deletePrice(run, state), late = deletePrice(fresh, state);
    expect(late / early).toBeCloseTo(curveValue(MERCHANT_PRICES.incomeReference, 600) / 60, 1);
    expect(minutes(late, 600)).toBeLessThanOrEqual(4);
  });
});
