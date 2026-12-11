// U2 regression: the shared shelf book must draw cards in exactly the order the
// stall used to shuffle inline, so a balance run and a human run see the same
// merchant shelves for the same seed.
import { describe, expect, it } from 'vitest';
import { buildRunConfig } from '../../../src/app/run-config';
import { offerViews } from '../../../src/app/offers';
import { CHARACTERS, SLOT_CAPS, allCards } from '../../../src/content';
import {
  applyOffer, buildShelf, buyCard, createMerchantState, createRun, shelfBook, tidyShelf, restockShelf, type Run,
} from '../../../src/game';

const BOOK = allCards();

/** The shuffle the app used before U2 extracted it (kept here as the reference). */
function legacyBook(run: Run): typeof BOOK {
  const book = BOOK.filter(card => !run.cards.sealed.includes(card.id));
  for (let i = book.length - 1; i > 0; i--) {
    const j = Math.floor(run.rng() * (i + 1));
    [book[i], book[j]] = [book[j]!, book[i]!];
  }
  return book;
}

function makeRun(seed: number): Run {
  return createRun({ character: CHARACTERS[0]!, ...buildRunConfig(seed) });
}

describe('merchant shelf book', () => {
  it('draws the same order as the old inline shuffle for the same seed', () => {
    const shared = makeRun(7), legacy = makeRun(7);
    expect(shelfBook(shared, BOOK).map(card => card.id)).toEqual(legacyBook(legacy).map(card => card.id));
    // Same rng consumption: the next roll must agree too, or every later roll drifts.
    expect(shared.rng()).toBe(legacy.rng());
  });

  it('leaves sealed cards out of the book', () => {
    const run = makeRun(7);
    run.cards.sealed = ['w_homing', 'p_might'];
    const book = shelfBook(run, BOOK);
    expect(book.map(card => card.id)).not.toContain('w_homing');
    expect(book.map(card => card.id)).not.toContain('p_might');
    expect(book).toHaveLength(BOOK.length - 2);
  });

  it('builds the same shelf on both paths when slots are open and when they are full', () => {
    for (const fill of [false, true]) {
      const shared = makeRun(9), legacy = makeRun(9);
      if (fill) {
        shared.cards.owned = BOOK.map(card => card.id);
        legacy.cards.owned = BOOK.map(card => card.id);
      }
      const state = createMerchantState();
      const fromShared = buildShelf(shared, state, shelfBook(shared, BOOK), SLOT_CAPS);
      const fromLegacy = buildShelf(legacy, createMerchantState(), legacyBook(legacy), SLOT_CAPS);
      expect(fromShared.cards.map(card => card.id), `fill=${fill}`).toEqual(fromLegacy.cards.map(card => card.id));
    }
  });
});

describe('R12: maxed cards never reach the shelf', () => {
  it('把 Lv4 卡买到 Lv5 后，货架里没有它，任何文字不含 Lv6', () => {
    const run = makeRun(3);
    const card = BOOK.find(c => c.id === run.startingWeapon)!;
    const state = run.cardStates.find(s => s.card.id === card.id)!;
    state.level = card.levels.length - 2; // Lv4

    // Lv4 还在货架上，界面显示“买后 Lv5”。
    let shelf = buildShelf(run, createMerchantState(), shelfBook(run, BOOK), SLOT_CAPS);
    expect(shelf.cards.map(c => c.id)).toContain(card.id);
    const before = offerViews([{ kind: 'card', card, isUpgrade: true }], run);
    expect(before[0]!.levelText).toContain('Lv5');

    // 买到 Lv5（满级）。
    applyOffer(run, { kind: 'card', card, isUpgrade: true }, BOOK);
    expect(state.level).toBe(card.levels.length - 1);

    // 货架里没有它了，界面文字不含 Lv6。
    shelf = buildShelf(run, createMerchantState(), shelfBook(run, BOOK), SLOT_CAPS);
    expect(shelf.cards.map(c => c.id)).not.toContain(card.id);
    const after = offerViews([{ kind: 'card', card, isUpgrade: true }], run);
    for (const view of after) {
      expect(`${view.levelText} ${view.next}`).not.toContain('Lv6');
    }
    expect(`${after[0]!.levelText}`).toContain('已满级');
  });

  it('满级升级卡不占货架名额，只剩新卡与未满级升级卡', () => {
    const run = makeRun(5);
    const owned = run.cardStates.map(s => s.card);
    for (const s of run.cardStates) s.level = s.card.levels.length - 1; // 全部满级
    const shelf = buildShelf(run, createMerchantState(), shelfBook(run, BOOK), SLOT_CAPS);
    for (const c of shelf.cards) {
      expect(owned.some(o => o.id === c.id), `${c.id} 满级仍在货架`).toBe(false);
    }
  });
});

describe('R12: the shelf already on screen is tidied after a purchase', () => {
  it('drops a card that 悟道 topped out although another card was bought', () => {
    const run = makeRun(3);
    const held = run.cardStates[0]!;
    held.level = held.card.levels.length - 1;
    const other = BOOK.find(c => c.id !== held.card.id)!;
    expect(tidyShelf(run, [held.card, other], SLOT_CAPS).map(c => c.id)).toEqual([other.id]);
  });

  it('drops new cards once their slot is full', () => {
    const run = makeRun(3);
    const attacks = BOOK.filter(c => c.slot === 'attack' && c.id !== run.startingWeapon);
    run.cards.owned = [run.startingWeapon, ...attacks.slice(0, SLOT_CAPS.attack - 1).map(c => c.id)];
    const unowned = attacks[SLOT_CAPS.attack]!;
    expect(tidyShelf(run, [unowned], SLOT_CAPS)).toEqual([]);
  });

  it('refuses to sell a maxed card and takes no gold', () => {
    const run = makeRun(3);
    const held = run.cardStates[0]!;
    held.level = held.card.levels.length - 1;
    run.gold = 999;
    const state = createMerchantState();
    expect(buyCard(run, held.card, state, 40)).toBe(false);
    expect(run.gold).toBe(999);
    expect(state.cardPurchases).toBe(0);
  });
});

describe('restockShelf', () => {
  it('replaces only the bought slot and leaves the others where they were', () => {
    const run = makeRun(5);
    const cards = BOOK;
    const shelf = buildShelf(run, createMerchantState(), shelfBook(run, cards), SLOT_CAPS).cards;
    const next = restockShelf(run, shelf, 1, cards, SLOT_CAPS);
    expect(next).toHaveLength(shelf.length);
    expect(next[0]).toBe(shelf[0]);
    expect(next[2]).toBe(shelf[2]);
    expect(next[1]!.id).not.toBe(shelf[1]!.id);
  });
});
