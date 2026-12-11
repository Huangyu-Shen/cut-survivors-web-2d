// 购买力锚定（R1）：任意时点一张卡的价格都必须约等于当时的 2-4 分钟收入，
// 价格随时间的缩放只由 merchant.income_reference 这一条基准收入曲率决定。
import { describe, expect, it } from 'vitest';
import { createRun, type Run } from '../../../src/game/world/run';
import {
  buildShelf, cardPrice, createMerchantState, healPrice, priceScale, priceScaleAt, refreshPrice, tierPrice,
} from '../../../src/game/loot/merchant';
import { curveValue } from '../../../src/game/loot/pickups';
import { MERCHANT, MERCHANT_PRICES, REFRESH_PRICES, SLOT_CAPS } from '../../../src/content/constants';
import { allCards, characterById, LAYERS, XP_CURVE } from '../../../src/content';

function makeRun(): Run {
  return createRun({
    character: characterById('sword-precision'),
    layers: LAYERS,
    seed: 42,
    xpCurve: XP_CURVE,
    merchantPrices: MERCHANT_PRICES,
    merchantPlan: MERCHANT,
  });
}

const BOOK = allCards();
/** 基准收入曲线上 t 秒时的金/分钟。 */
const incomeRate = (t: number): number => curveValue(MERCHANT_PRICES.incomeReference, t);
/** 一笔价格折合当时多少分钟收入。 */
const minutes = (price: number, t: number): number => price / incomeRate(t);
/** 价格按整数金取整，折算回分钟数时允许 1 金以内的舍入漂移。 */
function expectBand(price: number, t: number): void {
  const drift = 1 / incomeRate(t);
  const value = minutes(price, t);
  expect(value).toBeGreaterThanOrEqual(2 - drift);
  expect(value).toBeLessThanOrEqual(4 + drift);
}
/** 开局、中段、第 25 分钟三个时点（AE1）。 */
const TIMES = [0, 600, 1500];

describe('U1: card prices stay inside the 2-4 minute income band', () => {
  for (const t of TIMES) {
    it(`new and upgrade cards at t=${t}s, including the capped worst tier`, () => {
      const run = makeRun();
      run.clock.elapsed = t;
      const newCard = BOOK.find(c => c.id === 'w_volley')!;
      const upgradeCard = BOOK.find(c => c.id === run.startingWeapon)!;
      for (const purchases of [0, MERCHANT_PRICES.premiumCapCount, 99]) {
        const state = createMerchantState();
        state.cardPurchases = purchases;
        for (const card of [newCard, upgradeCard]) {
          expectBand(cardPrice(run, card, state), t);
        }
      }
    });
  }

  it('the purchase premium stops rising after premium_cap_count', () => {
    const at = (count: number): number => tierPrice(
      MERCHANT_PRICES.cardBasePriceNew, count, MERCHANT_PRICES.purchasePremium, MERCHANT_PRICES.premiumCapCount,
    );
    expect(at(0)).toBe(156);
    expect(at(2)).toBe(206);
    expect(at(3)).toBe(at(2));
    expect(at(99)).toBe(at(2));
  });
});

describe('U1: every service price follows the same curve', () => {
  it('the five refresh tiers are 2-4 minutes of opening income', () => {
    for (let i = 0; i < REFRESH_PRICES.length; i++) {
      const state = createMerchantState();
      state.refreshCount = i;
      const value = minutes(refreshPrice(state, REFRESH_PRICES), 0);
      expect(value).toBeGreaterThanOrEqual(2);
      expect(value).toBeLessThanOrEqual(4);
    }
  });

  it('refreshes stay inside the band later in the run too', () => {
    const run = makeRun();
    run.clock.elapsed = 600;
    const state = createMerchantState();
    const price = refreshPrice(state, REFRESH_PRICES, priceScale(run));
    expectBand(price, 600);
  });

  it('one shelf cannot be swept: three cards plus a heal reach 8 minutes of income', () => {
    const run = makeRun();
    const state = createMerchantState();
    const shelf = buildShelf(run, state, BOOK, SLOT_CAPS);
    expect(shelf.cards.length).toBe(3);
    const total = shelf.cards.reduce((sum, card) => sum + cardPrice(run, card, state), 0)
      + healPrice(state, MERCHANT_PRICES);
    expect(total).toBeGreaterThanOrEqual(8 * incomeRate(0));
  });
});

describe('U1: price scale is the normalized reference income curve', () => {
  it('is exactly 1 at the run start', () => {
    const run = makeRun();
    expect(priceScale(run)).toBe(1);
    expect(priceScaleAt(0, MERCHANT_PRICES)).toBe(1);
  });

  it('never falls as the clock runs', () => {
    const run = makeRun();
    let last = 0;
    for (let t = 0; t <= 1800; t += 30) {
      run.clock.elapsed = t;
      const scale = priceScale(run);
      expect(scale).toBeGreaterThanOrEqual(1);
      expect(scale).toBeGreaterThanOrEqual(last);
      last = scale;
    }
  });

  it('scales with the income rate at the same moment', () => {
    const run = makeRun();
    run.clock.elapsed = 450;
    expect(priceScale(run)).toBeCloseTo(incomeRate(450) / incomeRate(0), 9);
  });

  it('falls back to no scaling when the run carries no price table', () => {
    expect(priceScaleAt(900, null)).toBe(1);
  });
});
