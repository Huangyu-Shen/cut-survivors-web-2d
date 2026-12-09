// U2 regression: the shared shelf book must draw cards in exactly the order the
// stall used to shuffle inline, so a balance run and a human run see the same
// merchant shelves for the same seed.
import { describe, expect, it } from 'vitest';
import { buildRunConfig } from '../../../src/app/run-config';
import { CHARACTERS, SLOT_CAPS, allCards } from '../../../src/content';
import { buildShelf, createMerchantState, createRun, shelfBook, type Run } from '../../../src/game';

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
