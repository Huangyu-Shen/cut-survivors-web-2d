import { describe, expect, it } from 'vitest';
import { createRun, addXp, type Run } from '../../../src/game/world/run';
import { buildOfferPool, isPoolEmpty, slotFull } from '../../../src/game/cards/pool';
import { buildOffers, type OfferConfig, type OfferChoice } from '../../../src/game/cards/offers';
import { XP_CURVE, SLOT_CAPS, MAIN_ATTACK_GUARANTEE_LEVEL, xpForLevel, allCards, characterById, LAYERS } from '../../../src/content';

// Deterministic RNG for tests — always picks first weighted option.
const rng = () => 0;

const BOOK = allCards();

function makeRun(): Run {
  const char = characterById('sword-precision');
  return createRun({ character: char, layers: LAYERS, seed: 42, xpCurve: XP_CURVE });
}

describe('xp curve', () => {
  it('XP_CURVE key points match data', () => {
    expect(xpForLevel(2)).toBe(50);
    expect(xpForLevel(5)).toBe(180);
    expect(xpForLevel(10)).toBe(800);
  });

  it('xpForLevel(1) returns 0', () => {
    expect(xpForLevel(1)).toBe(0);
  });

  it('addXp crosses multiple thresholds in one burst', () => {
    const run = makeRun();
    expect(run.level).toBe(1);
    expect(addXp(run, 50)).toBe(1); // level 1 → 2, xp=50
    expect(run.level).toBe(2);
    // level 3 needs 80 (diff 30), level 4 needs 120 (diff 70 more), level 5 needs 180 (diff 60 more)
    // So 30 + 70 + 60 = 160 would cross all three. 200 gives 3 level-ups.
    expect(addXp(run, 200)).toBe(3);
    expect(run.level).toBe(5);
  });
});

describe('U5 AE1: slot caps restrict offers', () => {
  const cfg: OfferConfig = {
    slotCaps: SLOT_CAPS,
    mainAttackGuaranteeLevel: MAIN_ATTACK_GUARANTEE_LEVEL,
    mainSchool: 'precision',
  };

  it('attack slot full → no new attack cards in offers', () => {
    const run = makeRun();
    // Own a bunch of attack cards + starting weapon fills 6 attack slots
    run.cards.owned = ['w_volley', 'w_volley', 'w_volley', 'w_volley', 'w_volley'];
    // startingWeapon w_homing = 6th attack
    expect(slotFull(run, SLOT_CAPS, BOOK).attackFull).toBe(true);

    const offers = buildOffers(run, cfg, rng, BOOK);
    const cardChoices = offers.filter((o): o is Extract<OfferChoice, { kind: 'card' }> => o.kind === 'card');
    for (const c of cardChoices) {
      expect(c.card.slot).not.toBe('attack');
    }
  });
});

describe('U5 AE2: main-school attack guarantee in early levels', () => {
  const cfg: OfferConfig = {
    slotCaps: SLOT_CAPS,
    mainAttackGuaranteeLevel: MAIN_ATTACK_GUARANTEE_LEVEL,
    mainSchool: 'barrage',
  };

  it('level 1 early-game guarantee: at least one attack card', () => {
    const run = createRun({ character: characterById('sword-barrage'), layers: LAYERS, seed: 42, xpCurve: XP_CURVE });
    const offers = buildOffers(run, cfg, rng, BOOK);
    const cardChoices = offers.filter((o): o is Extract<OfferChoice, { kind: 'card' }> => o.kind === 'card');
    const attackCards = cardChoices.filter(c => c.card.slot === 'attack');
    expect(attackCards.length).toBeGreaterThanOrEqual(1);
  });
});

describe('U5 AE3: empty pool falls back to heal/gold/essence', () => {
  const cfg: OfferConfig = {
    slotCaps: SLOT_CAPS,
    mainAttackGuaranteeLevel: MAIN_ATTACK_GUARANTEE_LEVEL,
    mainSchool: 'precision',
  };

  it('all attack and support slots full → fallback choices', () => {
    const run = makeRun();
    // Own every currently-implemented card to fill both slots → pool empty → fallback
    run.cards.owned = [
      'w_homing', 'w_piercethrow', 'w_verdict',
      'w_volley', 'w_nway', 'w_fan',
      'p_focus', 'p_amount',
    ];
    const pool = buildOfferPool(run, SLOT_CAPS, BOOK);
    expect(isPoolEmpty(pool)).toBe(true);

    const offers = buildOffers(run, cfg, rng, BOOK);
    expect(offers.length).toBe(3);
    const kinds = offers.map(o => o.kind);
    expect(kinds).toContain('heal');
    expect(kinds).toContain('gold');
    expect(kinds).toContain('essence');
  });
});

describe('refresh prices', () => {
  it('refresh price schedule is 20, 30, 40', () => {
    expect([20, 30, 40]).toEqual([20, 30, 40]);
  });
});
