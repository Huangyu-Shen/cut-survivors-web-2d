import { describe, expect, it } from 'vitest';
import { createRun, type Run } from '../../../src/game/world/run';
import {
  createMerchantState, cardPrice, refreshPrice, healPrice,
  buyCard, refreshShelf, buyHeal, bossKickMerchant, tierPrice,
  buildShelf, stepMerchant, priceScale,
} from '../../../src/game/loot/merchant';
import { curveValue } from '../../../src/game/loot/pickups';
import { MERCHANT, MERCHANT_PRICES, REFRESH_PRICES, SLOT_CAPS } from '../../../src/content/constants';
import { BOSSES,  characterById, LAYERS, XP_CURVE } from '../../../src/content';
import { advanceLayer } from '../../../src/game/layers/transition';
import { legacyCards } from '../../fixtures/legacy-cards';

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

const BOOK = legacyCards();

describe('U8: merchant presence windows', () => {
  it('announce lead = 10s', () => expect(MERCHANT.notice).toBe(10));
  it('present duration = 45s', () => expect(MERCHANT.stay).toBe(45));
});

describe('U8 AE1: card price escalation', () => {
  // 断言按 R10/KTD3 改写：全部卡共用一个购买次数，每买一张所有卡价 ×1.15（旧断言按流派分别涨价）。
  it('first buy of new B-tier card = 2.6 minutes of opening income', () => {
    const state = createMerchantState();
    const run = makeRun();
    const card = BOOK.find(c => c.id === 'w_volley')!;
    expect(cardPrice(run, card, state)).toBe(156);
  });

  it('buy one card, every other card is up 15% — same school or not (R10)', () => {
    const state = createMerchantState();
    const run = makeRun();
    run.gold = 1000;
    const card = BOOK.find(c => c.id === 'w_volley')!;
    buyCard(run, card, state, cardPrice(run, card, state));
    expect(tierPrice(MERCHANT_PRICES.cardBasePriceNew, 1, MERCHANT_PRICES.purchasePremium)).toBe(179);
    // 另一个流派的新卡同样 ×1.15。
    const other = BOOK.find(c => c.school === 'summon' && !run.cards.owned.includes(c.id) && c.id !== run.startingWeapon)!;
    expect(cardPrice(run, other, state)).toBe(179);
    // 升级卡（主角初始武器）共用同一计数：120 × 1.15 = 138。
    const upgrade = BOOK.find(c => c.id === run.startingWeapon)!;
    expect(cardPrice(run, upgrade, state)).toBe(Math.round(MERCHANT_PRICES.cardBasePriceUpgrade * MERCHANT_PRICES.purchasePremium));
  });

  it('upgrade card price = 120 base, escalates with the same shared counter', () => {
    const state = createMerchantState();
    const run = makeRun();
    const card = BOOK.find(c => c.id === 'w_homing')!;
    expect(cardPrice(run, card, state)).toBe(120);
    state.cardPurchases = 2;
    expect(cardPrice(run, card, state)).toBe(tierPrice(120, 2, 1.15));
  });
});

describe('U8 AE2: refresh price schedule', () => {
  it('REFRESH_PRICES strictly increases', () => {
    expect(REFRESH_PRICES).toEqual([120, 150, 180, 210, 240]);
    for (let i = 1; i < REFRESH_PRICES.length; i++) expect(REFRESH_PRICES[i]!).toBeGreaterThan(REFRESH_PRICES[i - 1]!);
  });
  it('first refresh = 120', () => {
    const s = createMerchantState();
    expect(refreshPrice(s, REFRESH_PRICES)).toBe(120);
  });
  it('third refresh = 180, fourth = 210', () => {
    const s = createMerchantState();
    s.refreshCount = 2;
    expect(refreshPrice(s, REFRESH_PRICES)).toBe(180);
    s.refreshCount = 3;
    expect(refreshPrice(s, REFRESH_PRICES)).toBe(210);
  });
  it('later refreshes keep rising by the last step', () => {
    const s = createMerchantState();
    s.refreshCount = 5;
    expect(refreshPrice(s, REFRESH_PRICES)).toBe(270);
    s.refreshCount = 9;
    expect(refreshPrice(s, REFRESH_PRICES)).toBe(390);
  });
  it('every price follows the same reference income curve', () => {
    const run = makeRun();
    // 开局 t=0：缩放为 1，升级卡就是基础价。
    expect(priceScale(run)).toBe(1);
    expect(cardPrice(run, BOOK.find(c => c.id === 'w_homing')!, createMerchantState())).toBe(120);
    // 第 10 分钟：曲线 800 金/分钟 ÷ 开局 60 金/分钟。
    run.clock.elapsed = 600;
    expect(priceScale(run)).toBeCloseTo(curveValue(MERCHANT_PRICES.incomeReference, 600) / 60, 6);
    expect(cardPrice(run, BOOK.find(c => c.id === 'w_homing')!, createMerchantState()))
      .toBe(Math.round(120 * priceScale(run)));
  });
});

describe('U8 AE3: shelf logic — slot full → upgrades only', () => {
  it('normal shelf has new + upgrade cards', () => {
    const run = makeRun();
    const s = createMerchantState();
    const shelf = buildShelf(run, s, BOOK, SLOT_CAPS);
    expect(shelf.cards.length).toBeGreaterThan(0);
    expect(shelf.heal).toBe(true);
  });

  it('both slots full → shelf shows only upgrades (no new cards)', () => {
    const run = makeRun();
    run.cards.owned = BOOK.map(c => c.id);
    const s = createMerchantState();
    const shelf = buildShelf(run, s, BOOK, SLOT_CAPS);
    for (const c of shelf.cards) {
      expect(run.cards.owned.includes(c.id) || run.startingWeapon === c.id).toBe(true);
    }
  });
});

describe('U8 AE4: boss kick merchant', () => {
  it('phase=boss → state.phase becomes leaving', () => {
    const run = makeRun();
    run.phase = 'boss';
    const s = createMerchantState();
    s.phase = 'present';
    s.countdown = 20;
    bossKickMerchant(run, s);
    expect(s.phase).toBe('leaving');
    expect(s.countdown).toBe(0);
  });

  it('phase=field → no effect', () => {
    const run = makeRun();
    run.phase = 'field';
    const s = createMerchantState();
    s.phase = 'present';
    bossKickMerchant(run, s);
    expect(s.phase).toBe('present');
  });
});

describe('U8 heal', () => {
  // 断言按 KTD3 改写：回血单独计数、按 healPremium 单独涨价（旧断言共用 purchasePremium）。
  it('heal price starts at the data base and rises on its own counter', () => {
    const s = createMerchantState();
    expect(healPrice(s, MERCHANT_PRICES)).toBe(MERCHANT_PRICES.healBasePrice);
    s.healPurchases = 1;
    expect(healPrice(s, MERCHANT_PRICES)).toBe(Math.round(MERCHANT_PRICES.healBasePrice * MERCHANT_PRICES.healPremium));
    // 买卡不影响回血价（两条计数分开）。
    s.cardPurchases = 3;
    expect(healPrice(s, MERCHANT_PRICES)).toBe(Math.round(MERCHANT_PRICES.healBasePrice * MERCHANT_PRICES.healPremium));
  });
});

describe('purchase success / fail on gold', () => {
  it('buyCard returns false when gold insufficient', () => {
    const run = makeRun();
    run.gold = 0;
    const s = createMerchantState();
    const card = BOOK[0]!;
    expect(buyCard(run, card, s, 60)).toBe(false);
  });

  it('buyCard deducts gold and increments the shared card counter (R10)', () => {
    const run = makeRun();
    run.gold = 100;
    const s = createMerchantState();
    const card = BOOK.find(c => c.id === 'w_volley')!;
    expect(buyCard(run, card, s, 50)).toBe(true);
    expect(run.gold).toBe(50);
    expect(s.cardPurchases).toBe(1);
    // 买一张后，别的流派卡价跟着涨（共用计数）。
    const other = BOOK.find(c => c.school === 'summon' && c.id !== run.startingWeapon)!;
    expect(cardPrice(run, other, s)).toBe(Math.round(MERCHANT_PRICES.cardBasePriceNew * MERCHANT_PRICES.purchasePremium));
  });

  it('refreshShelf increments refreshCount', () => {
    const run = makeRun();
    run.gold = 100;
    const s = createMerchantState();
    expect(refreshShelf(run, s, 20)).toBe(true);
    expect(run.gold).toBe(80);
    expect(s.refreshCount).toBe(1);
  });
});

describe('Covers AE2 (R9/R10): price escalation survives a floor change', () => {
  it('买两张卡后进第 2 层，任意流派的新卡价仍按两次涨价', () => {
    const run = makeRun();
    run.gold = 1000;
    const a = BOOK.find(c => c.id === 'w_volley')!;
    const b = BOOK.find(c => c.school === 'summon' && c.id !== run.startingWeapon && c.id !== a.id)!;
    buyCard(run, a, run.merchant, cardPrice(run, a, run.merchant));
    buyCard(run, b, run.merchant, cardPrice(run, b, run.merchant));
    advanceLayer(run, BOSSES[0]!);
    expect(run.merchant.cardPurchases).toBe(2);
    // 换层后任意流派的新卡 = 40 × 1.15²，购买记录没有清零。
    const other = BOOK.find(c => c.school === 'element' && c.id !== run.startingWeapon && c.id !== a.id && c.id !== b.id && !run.cards.owned.includes(c.id))!;
    expect(cardPrice(run, other, run.merchant)).toBe(tierPrice(MERCHANT_PRICES.cardBasePriceNew, 2, MERCHANT_PRICES.purchasePremium));
  });

  it('换层只重置到访状态：位置与到访序号归零，购买/回血/刷新计数保留', () => {
    const run = makeRun();
    run.gold = 1000;
    run.merchant.cardPurchases = 2;
    run.merchant.healPurchases = 1;
    run.merchant.refreshCount = 4;
    run.merchant.phase = 'present';
    run.merchant.visit = 2;
    advanceLayer(run, BOSSES[0]!);
    expect(run.merchant.phase).toBe('absent');
    expect(run.merchant.visit).toBe(0);
    expect(run.merchant.cardPurchases).toBe(2);
    expect(run.merchant.healPurchases).toBe(1);
    expect(run.merchant.refreshCount).toBe(4);
  });
});

describe('Covers F-AE5: the merchant walks in from beyond the screen edge', () => {
  const plan = { ...MERCHANT, visits: [75] };

  /** A run just past the first visit's time, with the merchant about to arrive. */
  function aboutToArrive(): { run: Run; state: ReturnType<typeof createMerchantState> } {
    const run = makeRun();
    run.clock.elapsed = 75.1;
    return { run, state: createMerchantState() };
  }

  it('Covers F-AE5. the walk starts past the screen edge on one bearing, headed for the plan distance', () => {
    const { run, state } = aboutToArrive();
    stepMerchant(run, state, plan, 0.016);
    expect(state.phase).toBe('arriving');
    const halfW = plan.enterSpan[0] / 2, halfH = plan.enterSpan[1] / 2;
    const start = Math.hypot(state.x - run.player.x, state.y - run.player.y);
    expect(start).toBeGreaterThanOrEqual(Math.min(halfW, halfH) + plan.enterMargin - 0.001);
    expect(start).toBeLessThanOrEqual(Math.max(halfW, halfH) + plan.enterMargin + 0.001);
    expect(Math.hypot(state.stopX - run.player.x, state.stopY - run.player.y)).toBeCloseTo(plan.distance, 6);
  });

  it('Covers F-AE5. he walks at enterSpeed and only sets up with the full stay once there', () => {
    const { run, state } = aboutToArrive();
    stepMerchant(run, state, plan, 0.016);
    const left = () => Math.hypot(state.stopX - state.x, state.stopY - state.y);
    const before = left();
    stepMerchant(run, state, plan, 0.25);
    expect(before - left()).toBeCloseTo(plan.enterSpeed * 0.25, 6);
    expect(state.phase).toBe('arriving');
    for (let i = 0; i < 60 * 3; i++) {
      if (state.phase !== 'arriving') break;
      stepMerchant(run, state, plan, 0.016);
    }
    expect(state.phase).toBe('present');
    expect(left()).toBeCloseTo(0, 6);
    expect(state.countdown).toBeLessThanOrEqual(plan.stay);
    expect(state.countdown).toBeGreaterThan(plan.stay - 1);
  });

  it('Covers F-AE5. a BOSS fight interrupts the walk-in exactly like it interrupts a stall', () => {
    const { run, state } = aboutToArrive();
    stepMerchant(run, state, plan, 0.016);
    expect(state.phase).toBe('arriving');
    run.phase = 'boss';
    stepMerchant(run, state, plan, 0.016);
    expect(state.phase).toBe('absent');
    expect(state.visit).toBe(1);
  });
});
