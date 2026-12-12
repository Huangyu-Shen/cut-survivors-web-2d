// The card tables of 0.1.7 (87 cards, seven schools), frozen as test fixtures.
// Tests that exercise engine behaviour build their runs from these so they do not
// depend on which cards the shipped deck happens to contain (plan U3).
import roster from './legacy-cards/card_roster.json';
import barrage from './legacy-cards/cards_barrage.json';
import precision from './legacy-cards/cards_precision.json';
import melee from './legacy-cards/cards_melee.json';
import element from './legacy-cards/cards_element.json';
import summon from './legacy-cards/cards_summon.json';
import guard from './legacy-cards/cards_guard.json';
import functional from './legacy-cards/cards_functional.json';
import { readCards, type Card, type RosterEntry } from '../../src/content';

/** The frozen roster; schools are the 0.1.7 ones, not the shipped streams. */
export const LEGACY_ROSTER = roster.cards as unknown as readonly RosterEntry[];

/** Every card of the 0.1.7 deck, read without the affix rule. */
export function legacyCards(): Card[] {
  return [precision, barrage, melee, element, summon, guard, functional].flatMap(file => readCards(file, LEGACY_ROSTER, false));
}

/**
 * Lets the BOSS learn old-deck moves by card id: the run's move table becomes the legacy cards
 * and `ids` are marked as taken. Engine tests use this to feed the BOSS a known move.
 */
export function teachBoss(run: { affixTable: unknown; taken: { affixId: string; cardId: string }[] }, ids: readonly string[]): void {
  (run as { affixTable: unknown }).affixTable = legacyCards();
  run.taken.push(...ids.map(id => ({ affixId: id, cardId: id })));
}
