// Builds the offer pool for one upgrade roll, given a Run's current state.
import type { Card } from '../../content';
import type { Run } from '../world/run';

export interface SlotCapConfig {
  attack: number;
  support: number;
}

export interface PoolResult {
  /** Cards that are still missing from the loadout and fit in their slot. */
  availableNewCards: Card[];
  /** Attack cards owned that haven't reached MAX_LEVEL yet. */
  availableUpgrades: Card[];
  /** True iff the attack slot has room. */
  attackCap: number;
  /** True iff the support slot has room. */
  supportCap: number;
}

/** Counts attack/support cards in the loadout without double-counting the starting weapon. */
export function slotFull(run: Run, caps: SlotCapConfig, book: readonly Card[]): { attackFull: boolean; supportFull: boolean } {
  const ownedSet = new Set(run.cards.owned);
  const sealedSet = new Set(run.cards.sealed);
  // Only add startingWeapon if it hasn't been injected into owned and hasn't been sealed to free its slot.
  const extraStartAttack = run.startingWeapon && !ownedSet.has(run.startingWeapon) && !sealedSet.has(run.startingWeapon)
    && book.find(b => b.id === run.startingWeapon)?.slot === 'attack' ? 1 : 0;
  const attackCount = run.cards.owned.filter(id => book.find(b => b.id === id)?.slot === 'attack').length + extraStartAttack;
  const supportCount = run.cards.owned.filter(id => book.find(b => b.id === id)?.slot === 'support').length;
  return { attackFull: attackCount >= caps.attack, supportFull: supportCount >= caps.support };
}

/**
 * Build the candidate pool for offers.
 * @param run The current run state.
 * @param caps Slot capacity limits.
 * @param book The full card table (passed in from content layer, game layer can't import it directly).
 */
export function buildOfferPool(run: Run, caps: SlotCapConfig, book: readonly Card[]): PoolResult {
  // Starting weapon always occupies its slot; sealed cards never return to the pool;
  // cards removed at the stall never come back as "new" either (KTD2).
  const ownedIds = new Set(run.cards.owned);
  ownedIds.add(run.startingWeapon);
  for (const id of run.cards.sealed) ownedIds.add(id);
  for (const id of run.cards.deleted) ownedIds.add(id);

  const { attackFull, supportFull } = slotFull(run, caps, book);

  const availableNewCards: Card[] = book.filter(c => {
    if (ownedIds.has(c.id)) return false;
    if (c.slot === 'attack' && attackFull) return false;
    if (c.slot === 'support' && supportFull) return false;
    return true;
  });

  // Upgrades: owned, unsealed cards with a higher level row still to reach.
  const sealed = new Set(run.cards.sealed);
  const availableUpgrades: Card[] = run.cardStates
    .filter(s => !sealed.has(s.card.id) && s.level < s.card.levels.length - 1)
    .map(s => s.card);

  return { availableNewCards, availableUpgrades, attackCap: caps.attack, supportCap: caps.support };
}

/** Whether the pool is completely empty — triggers the fallback path. */
export function isPoolEmpty(pool: PoolResult): boolean {
  return pool.availableNewCards.length === 0 && pool.availableUpgrades.length === 0;
}
