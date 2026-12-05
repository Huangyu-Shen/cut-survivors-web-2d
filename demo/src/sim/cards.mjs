import { resolveMilestoneAtLevel } from './attributes.mjs';
import { LEVELUP_HANDLERS } from './card-handlers.mjs';

/**
 * Sample ~60 cards from the full 131-card catalog guaranteeing starting weapon and >= 7 offensive cards.
 */
export function buildRunCardPool({ allCards, startingWeaponId, rng, constants }) {
  const targetSize = constants.runPoolSize ?? 60;
  const selected = new Map();
  const byId = new Map(allCards.map((c) => [c.id, c]));

  const startCard = byId.get(startingWeaponId);
  if (startCard) {
    selected.set(startCard.id, startCard);
  }

  const offensivePool = rng.shuffle(
    allCards.filter((c) => c.playerSpec?.isOffensiveAction && c.id !== startingWeaponId)
  );
  for (const card of offensivePool) {
    if (selected.size >= 14) break;
    selected.set(card.id, card);
  }

  const remaining = rng.shuffle(allCards.filter((c) => !selected.has(c.id)));
  for (const card of remaining) {
    if (selected.size >= targetSize) break;
    selected.set(card.id, card);
  }

  return [...selected.values()];
}

/**
 * Count currently owned cards capable of offensive output (weapon + summon + offensive tags).
 */
export function countOffensiveCards(run) {
  let count = 0;
  for (const owned of run.ownedCards.values()) {
    const c = owned.card;
    if (!c) continue;
    if (c.type === 'weapon' || c.type === 'summon') {
      count += 1;
    }
  }
  return count;
}

/**
 * Install a card at level 1 into run.ownedCards and run one-shot install hooks.
 */
export function installCard(run, card) {
  if (!card) return null;
  const existing = run.ownedCards.get(card.id);
  if (existing) {
    return upgradeCard(run, card);
  }

  const entry = {
    cardId: card.id,
    card,
    level: 1,
    tunaBias: null,
  };
  run.ownedCards.set(card.id, entry);
  applyCardOneShotEffect(run, entry);
  return entry;
}

/**
 * Upgrade an already owned card up to its card.maxLevel and trigger one-shot milestone hooks.
 */
export function upgradeCard(run, card) {
  const entry = run.ownedCards.get(card.id);
  if (!entry) return installCard(run, card);
  if (entry.level >= card.maxLevel) return entry;
  entry.level += 1;
  applyCardOneShotEffect(run, entry);
  return entry;
}

/**
 * Remove a card completely by id and purge all projectiles, summons, zones, and timers created by it.
 */
export function uninstallCard(run, cardId) {
  run.ownedCards.delete(cardId);
  run.activeWeaponsCooldowns.delete(cardId);
  run.passiveTriggersState.delete(cardId);
  run.summons = run.summons.filter((s) => s.cardId !== cardId);
  run.zones = run.zones.filter((z) => z.cardId !== cardId);
  run.friendlyProjectiles = run.friendlyProjectiles.filter((p) => p.cardId !== cardId);
}

function applyCardOneShotEffect(run, entry) {
  if (!entry?.card) return;
  const ms = resolveMilestoneAtLevel(entry.card.playerSpec?.milestones, entry.level);
  if (!ms) return;

  // #6: Dispatch handlers from card-bindings.json trigger arrays instead of hardcoded card IDs.
  const triggers = entry.card.triggers ?? {};
  const triggerTypes = ['on_install', 'on_levelup'];
  for (const triggerType of triggerTypes) {
    const handlerKeys = triggers[triggerType];
    if (!handlerKeys) continue;
    const keys = Array.isArray(handlerKeys) ? handlerKeys : [handlerKeys];
    for (const key of keys) {
      const handler = LEVELUP_HANDLERS[key];
      if (handler) handler(run, entry, ms);
    }
  }
}
