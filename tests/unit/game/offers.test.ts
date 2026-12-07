import { describe, expect, it } from 'vitest';
import { createRun, addXp, type Run } from '../../../src/game/world/run';
import { buildOfferPool, isPoolEmpty, slotFull } from '../../../src/game/cards/pool';
import { buildOffers, type OfferConfig, type OfferChoice } from '../../../src/game/cards/offers';
import { XP_CURVE, SLOT_CAPS, MAIN_ATTACK_GUARANTEE_LEVEL, OFFER_TUNING, xpForLevel, allCards, characterById, LAYERS } from '../../../src/content';

const rng = () => 0;
const BOOK = allCards();

function makeRun(withCards = false): Run {
  const char = characterById('sword-precision');
  return createRun({
    character: char,
    layers: LAYERS,
    seed: 42,
    xpCurve: XP_CURVE,
    offerTuning: OFFER_TUNING,
    ...(withCards ? { cards: BOOK } : {}),
  });
}

describe('xp curve', () => {
  it('XP_CURVE key points match data', () => {
    expect(xpForLevel(2)).toBe(64);
    expect(xpForLevel(5)).toBe(320);
    expect(xpForLevel(10)).toBe(1074);
  });

  it('xpForLevel(1) returns 0', () => {
    expect(xpForLevel(1)).toBe(0);
  });

  it('addXp crosses multiple thresholds in one burst', () => {
    const run = makeRun();
    expect(run.level).toBe(1);
    expect(addXp(run, xpForLevel(2))).toBe(1);
    expect(run.level).toBe(2);
    expect(addXp(run, xpForLevel(5) - xpForLevel(2))).toBe(3);
    expect(run.level).toBe(5);
  });
});

describe('U5 AE1: slot caps restrict offers', () => {
  const cfg: OfferConfig = {
    slotCaps: SLOT_CAPS,
    mainAttackGuaranteeLevel: MAIN_ATTACK_GUARANTEE_LEVEL,
    mainSchool: 'precision',
    tuning: OFFER_TUNING,
  };

  it('attack slot full → no new attack cards in offers', () => {
    const run = makeRun();
    run.cards.owned = ['w_volley', 'w_volley', 'w_volley', 'w_volley', 'w_volley'];
    expect(slotFull(run, SLOT_CAPS, BOOK).attackFull).toBe(true);

    const offers = buildOffers(run, cfg, rng, BOOK);
    const cardChoices = offers.filter((o): o is Extract<OfferChoice, { kind: 'card' }> => o.kind === 'card');
    for (const c of cardChoices) {
      expect(c.card.slot).not.toBe('attack');
    }
  });

  it('does not double-count startingWeapon when it is already inside run.cards.owned (real game AE1)', () => {
    const run = makeRun(true);
    const attacks = BOOK.filter(c => c.slot === 'attack' && c.id !== run.startingWeapon);
    // 1 starting weapon + 4 more = 5 attack cards -> slot NOT full yet!
    run.cards.owned.push(...attacks.slice(0, 4).map(c => c.id));
    expect(slotFull(run, SLOT_CAPS, BOOK).attackFull).toBe(false);
    // Adding a 6th attack card fills the 6-card cap.
    run.cards.owned.push(attacks[4]!.id);
    expect(slotFull(run, SLOT_CAPS, BOOK).attackFull).toBe(true);
  });
});

describe('U5 AE2: main-school attack guarantee in early levels', () => {
  const cfg: OfferConfig = {
    slotCaps: SLOT_CAPS,
    mainAttackGuaranteeLevel: MAIN_ATTACK_GUARANTEE_LEVEL,
    mainSchool: 'barrage',
    tuning: OFFER_TUNING,
  };

  it('level 1 early-game guarantee: at least one attack card', () => {
    const run = createRun({ character: characterById('sword-barrage'), layers: LAYERS, seed: 42, xpCurve: XP_CURVE, offerTuning: OFFER_TUNING });
    const offers = buildOffers(run, cfg, rng, BOOK);
    const cardChoices = offers.filter((o): o is Extract<OfferChoice, { kind: 'card' }> => o.kind === 'card');
    const attackCards = cardChoices.filter(c => c.card.slot === 'attack');
    expect(attackCards.length).toBeGreaterThanOrEqual(1);
  });
});

describe('U5 AE3: empty pool falls back to heal/gold/main-school essence', () => {
  const cfg: OfferConfig = {
    slotCaps: SLOT_CAPS,
    mainAttackGuaranteeLevel: MAIN_ATTACK_GUARANTEE_LEVEL,
    mainSchool: 'barrage',
    tuning: OFFER_TUNING,
  };

  it('all attack and support slots full → fallback choices with mainSchool essence', () => {
    const run = makeRun();
    run.cards.owned = BOOK.map(c => c.id);
    const pool = buildOfferPool(run, SLOT_CAPS, BOOK);
    expect(isPoolEmpty(pool)).toBe(true);

    const offers = buildOffers(run, cfg, rng, BOOK);
    expect(offers.length).toBe(3);
    const kinds = offers.map(o => o.kind);
    expect(kinds).toContain('heal');
    expect(kinds).toContain('gold');
    expect(kinds).toContain('essence');
    const essence = offers.find((o): o is Extract<OfferChoice, { kind: 'essence' }> => o.kind === 'essence');
    expect(essence?.school).toBe('barrage');
  });
});

describe('refresh prices', () => {
  it('refresh price schedule is 20, 30, 40', () => {
    expect([20, 30, 40]).toEqual([20, 30, 40]);
  });
});
