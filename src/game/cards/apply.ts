// Puts a taken level-up offer into the run: a new card, a card's next level, or a fallback reward.
import type { Card } from '../../content';
import { grantEssence, refreshRunStats, type Run } from '../world/run';
import type { OfferChoice } from './offers';
import { addOwnedCard } from './runtime';
import { cardBonuses } from './bonuses';

/**
 * Applies one offer the player took. A card offer either adds the card at level one or
 * raises an owned card one level. Heal and gold act on the run at once; essence has no
 * system to land in yet, so it changes nothing.
 */
export function applyOffer(run: Run, choice: OfferChoice, book: readonly Card[]): void {
  if (choice.kind === 'heal') run.player.hp = Math.min(run.player.maxHp, run.player.hp + choice.amount);
  else if (choice.kind === 'gold') run.gold += choice.amount;
  else if (choice.kind === 'essence') grantEssence(run, choice.school, choice.amount);
  else if (choice.kind === 'card') {
    const owned = run.cardStates.some(s => s.card.id === choice.card.id);
    if (!owned) addOwnedCard(run, choice.card.id, book, run.cardStates);
    const chance = cardBonuses(run.cardStates, run.bulletTuning?.cooldownCap).autoLevelUpChance;
    const extra = chance > 0 && run.rng() < chance ? 1 : 0;
    const state = run.cardStates.find(s => s.card.id === choice.card.id);
    if (state) {
      const gain = (owned ? 1 : 0) + extra;
      state.level = Math.min(state.card.levels.length - 1, state.level + gain);
    }
    refreshRunStats(run);
  }
}
