import { describe, expect, it } from 'vitest';
import { createRun, type Run } from '../../../src/game/world/run';
import {
  createMerchantState, cardPrice, refreshPrice, healPrice,
  buyCard, refreshShelf, buyHeal, bossKickMerchant, tierPrice, tierKey,
  buildShelf,
  CARD_BASE_PRICE_NEW, CARD_BASE_PRICE_UPGRADE, HEAL_BASE_PRICE,
  MERCHANT_PURCHASE_PREMIUM,
  MERCHANT_ANNOUNCE_LEAD, MERCHANT_PRESENT_DURATION,
} from '../../../src/game/loot/merchant';
import { REFRESH_PRICES, SLOT_CAPS } from '../../../src/content/constants';
import { allCards, characterById, LAYERS, XP_CURVE } from '../../../src/content';

function makeRun(): Run {
  return createRun({
    character: characterById('sword-precision'),
    layers: LAYERS,
    seed: 42,
    xpCurve: XP_CURVE,
  });
}

const BOOK = allCards();

describe('U8: merchant presence windows', () => {
  it('announce lead = 10s', () => expect(MERCHANT_ANNOUNCE_LEAD).toBe(10));
  it('present duration = 45s', () => expect(MERCHANT_PRESENT_DURATION).toBe(45));
});

describe('U8 AE1: card price escalation', () => {
  it('first buy of new B-tier card = 60', () => {
    const state = createMerchantState();
    const run = makeRun();
    // Find w_volley (barrage, attack, unowned by sword-precision starting)
    const card = BOOK.find(c => c.id === 'w_volley')!;
    expect(cardPrice(run, card, state)).toBe(60);
  });

  it('buy same tier once, next card in that tier = 75 (60 × 1.25)', () => {
    const state = createMerchantState();
    const run = makeRun();
    const card = BOOK.find(c => c.id === 'w_volley')!;
    const price = cardPrice(run, card, state);
    buyCard(run, card, state, price);
    // Same tierKey → times = 1
    expect(tierPrice(CARD_BASE_PRICE_NEW, 1)).toBeCloseTo(75, 1);
  });

  it('upgrade card price = 40 base, escalates separately', () => {
    const state = createMerchantState();
    const run = makeRun();
    // w_homing is starting weapon → owned
    const card = BOOK.find(c => c.id === 'w_homing')!;
    expect(cardPrice(run, card, state)).toBe(40);
  });
});

describe('U8 AE2: refresh price schedule', () => {
  it('REFRESH_PRICES = [20, 30, 40]', () => expect(REFRESH_PRICES).toEqual([20, 30, 40]));
  it('first refresh = 20', () => {
    const s = createMerchantState();
    expect(refreshPrice(s, REFRESH_PRICES)).toBe(20);
  });
  it('third refresh = 40', () => {
    const s = createMerchantState();
    s.refreshCount = 2; // third refresh (0-indexed)
    expect(refreshPrice(s, REFRESH_PRICES)).toBe(40);
  });
  it('fourth refresh stays at 40 (capped)', () => {
    const s = createMerchantState();
    s.refreshCount = 5;
    expect(refreshPrice(s, REFRESH_PRICES)).toBe(40);
  });
});

describe('U8 AE3: shelf logic — slot full → upgrades only', () => {
  it('normal shelf has new + upgrade cards', () => {
    const run = makeRun();
    const s = createMerchantState();
    const shelf = buildShelf(run, s, BOOK);
    expect(shelf.cards.length).toBeGreaterThan(0);
    expect(shelf.heal).toBe(true);
  });

  it('both slots full → shelf shows only upgrades (no new cards)', () => {
    const run = makeRun();
    // Own every attack AND support card → both slots full
    run.cards.owned = [
      'w_piercethrow', 'w_verdict', 'w_volley', 'w_nway', 'w_fan',  // 5 attack + startingWeapon w_homing = 6
      'p_focus', 'p_amount',                                       // 2 support
    ];
    const s = createMerchantState();
    const shelf = buildShelf(run, s, BOOK);
    // All shelf cards must be owned (both slots full → no new cards available)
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
  it('heal base 30, ×1.25 per purchase', () => {
    const s = createMerchantState();
    expect(healPrice(s)).toBe(30);
    s.tierPurchases['heal'] = 1;
    expect(healPrice(s)).toBe(38);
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
    expect(buyCard(run, card, s, 60)).toBe(true);
    expect(run.gold).toBe(40);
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
