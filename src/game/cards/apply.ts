// Puts a taken level-up offer into the run: a new card, a card's next level, or a fallback reward.
import type { Card } from '../../content';
import { grantEssence, refreshRunStats, type Run } from '../world/run';
import type { OfferChoice } from './offers';
import { addOwnedCard } from './runtime';
import { cardBonuses } from './bonuses';

/** The card 悟道 pushed one extra level (KTD5/R17); `level` is the 1-based level it reached. */
export interface ComprehensionResult {
  cardId: string;
  name: string;
  level: number;
}

/** What one applied offer settled into (KTD5). */
export interface OfferResult {
  comprehension: ComprehensionResult | null;
}

/**
 * Applies one offer the player took. A card offer either adds the card at level one or
 * raises an owned card one level. Heal and gold act on the run at once; essence has no
 * system to land in yet, so it changes nothing.
 * Returns what the pick settled into (KTD5): which card 悟道 pushed one extra level.
 */
export function applyOffer(run: Run, choice: OfferChoice, book: readonly Card[]): OfferResult {
  if (choice.kind === 'heal') {
    run.player.hp = Math.min(run.player.maxHp, run.player.hp + choice.amount);
    return { comprehension: null };
  }
  if (choice.kind === 'gold') {
    run.gold += choice.amount;
    return { comprehension: null };
  }
  if (choice.kind === 'essence') {
    grantEssence(run, choice.school, choice.amount);
    return { comprehension: null };
  }
  const owned = run.cardStates.some(s => s.card.id === choice.card.id);
  if (!owned) addOwnedCard(run, choice.card.id, book, run.cardStates);
  const chance = cardBonuses(run.cardStates, run.bulletTuning?.cooldownCap).autoLevelUpChance;
  const extra = chance > 0 && run.rng() < chance ? 1 : 0;
  const state = run.cardStates.find(s => s.card.id === choice.card.id);
  const max = state ? state.card.levels.length - 1 : 0;
  if (state) state.level = Math.min(max, state.level + (owned ? 1 : 0));
  // 悟道's free level lands on the picked card while it still has room (R17); when the
  // pick topped it out, it goes to another unsealed, unmaxed held card (AE4), and only
  // fizzles when every held card is already maxed — never an error.
  let comprehension: ComprehensionResult | null = null;
  if (extra > 0 && state) {
    const target = state.level < max
      ? state
      : run.cardStates.find(s => s !== state && !run.cards.sealed.includes(s.card.id) && s.level < s.card.levels.length - 1);
    if (target) {
      target.level += 1;
      comprehension = { cardId: target.card.id, name: target.card.name, level: target.level + 1 };
    }
  }
  refreshRunStats(run);
  return { comprehension };
}
