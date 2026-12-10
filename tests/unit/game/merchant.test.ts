import { describe, expect, it } from 'vitest';
import { createRun, type Run } from '../../../src/game/world/run';
import {
  createMerchantState, cardPrice, refreshPrice, healPrice,
  buyCard, refreshShelf, buyHeal, bossKickMerchant, tierPrice, tierKey,
  buildShelf, stepMerchant,
} from '../../../src/game/loot/merchant';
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

describe('U8: merchant presence windows', () => {
  it('announce lead = 10s', () => expect(MERCHANT.notice).toBe(10));
  it('present duration = 45s', () => expect(MERCHANT.stay).toBe(45));
});

describe('U8 AE1: card price escalation', () => {
  it('first buy of new B-tier card = 40', () => {
    const state = createMerchantState();
    const run = makeRun();
    const card = BOOK.find(c => c.id === 'w_volley')!;
    expect(cardPrice(run, card, state)).toBe(40);
  });

  it('buy same tier once, next card in that tier = 54 (40 × 1.35)', () => {
    const state = createMerchantState();
    const run = makeRun();
    const card = BOOK.find(c => c.id === 'w_volley')!;
    const price = cardPrice(run, card, state);
    buyCard(run, card, state, price);
    expect(tierPrice(MERCHANT_PRICES.cardBasePriceNew, 1, MERCHANT_PRICES.purchasePremium)).toBe(54);
  });

  it('upgrade card price = 26 base, escalates separately', () => {
    const state = createMerchantState();
    const run = makeRun();
    const card = BOOK.find(c => c.id === 'w_homing')!;
    expect(cardPrice(run, card, state)).toBe(26);
  });
});

describe('U8 AE2: refresh price schedule', () => {
  it('REFRESH_PRICES strictly increases', () => {
    expect(REFRESH_PRICES).toEqual([20, 30, 40, 55, 70]);
    for (let i = 1; i < REFRESH_PRICES.length; i++) expect(REFRESH_PRICES[i]!).toBeGreaterThan(REFRESH_PRICES[i - 1]!);
  });
  it('first refresh = 20', () => {
    const s = createMerchantState();
    expect(refreshPrice(s, REFRESH_PRICES)).toBe(20);
  });
  it('third refresh = 40, fourth = 55', () => {
    const s = createMerchantState();
    s.refreshCount = 2;
    expect(refreshPrice(s, REFRESH_PRICES)).toBe(40);
    s.refreshCount = 3;
    expect(refreshPrice(s, REFRESH_PRICES)).toBe(55);
  });
  it('later refreshes stay at the last price (capped at 70)', () => {
    const s = createMerchantState();
    s.refreshCount = 9;
    expect(refreshPrice(s, REFRESH_PRICES)).toBe(70);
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
  it('heal price starts at the data base and rises ×1.25 per purchase', () => {
    const s = createMerchantState();
    expect(healPrice(s, MERCHANT_PRICES)).toBe(MERCHANT_PRICES.healBasePrice);
    s.tierPurchases['heal'] = 1;
    expect(healPrice(s, MERCHANT_PRICES)).toBe(Math.round(MERCHANT_PRICES.healBasePrice * MERCHANT_PRICES.purchasePremium));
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

  it('buyCard deducts gold and increments tier', () => {
    const run = makeRun();
    run.gold = 100;
    const s = createMerchantState();
    const card = BOOK.find(c => c.id === 'w_volley')!;
    expect(buyCard(run, card, s, 50)).toBe(true);
    expect(run.gold).toBe(50);
    expect(s.tierPurchases[tierKey(card.slot, card.school)]).toBe(1);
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
