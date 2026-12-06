// Three-of-a-kind offer pool for level-up. Respects slot caps,
// school bias, and guarantees from the plan.
import type { Card } from '../../content';
import type { Run } from '../world/run';
import { buildOfferPool, isPoolEmpty, type PoolResult, type SlotCapConfig } from './pool';

/** One card in an offer, or one of the three fallback choices. */
export type OfferChoice =
  | { kind: 'card'; card: Card; isUpgrade: boolean }
  | { kind: 'heal'; amount: number }
  | { kind: 'gold'; amount: number }
  | { kind: 'essence'; school: string; amount: number };

export interface OfferConfig {
  slotCaps: SlotCapConfig;
  mainAttackGuaranteeLevel: number;
  mainSchool: string;
}

/** How many level-ups consumed so far. */
function levelUpCount(run: Run): number {
  return run.level - 1;
}

/** Does the loadout already contain at least one main-school attack card? */
function hasMainSchoolAttack(run: Run, mainSchool: string, book: readonly Card[]): boolean {
  const owned = [run.startingWeapon, ...run.cards.owned];
  return owned.some(id => {
    const c = book.find(b => b.id === id);
    return c?.school === mainSchool && c.slot === 'attack';
  });
}

/** Weighted pick from available cards, excluding already-picked ids. */
function weightedPick(
  pool: PoolResult,
  rng: () => number,
  mainSchool: string,
  excludedIds: Set<string>,
): Card | null {
  const buckets: { cards: Card[]; weight: number }[] = [];
  const newCards = pool.availableNewCards.filter(c => !excludedIds.has(c.id));
  const upgrades = pool.availableUpgrades.filter(c => !excludedIds.has(c.id));

  const sameAttack = newCards.filter(c => c.school === mainSchool && c.slot === 'attack');
  const otherAttack = newCards.filter(c => c.school !== mainSchool && c.slot === 'attack');
  const sameSupport = newCards.filter(c => c.school === mainSchool && c.slot === 'support');
  const otherSupport = newCards.filter(c => c.school !== mainSchool && c.slot === 'support');

  if (sameAttack.length) buckets.push({ cards: sameAttack, weight: 3 });
  if (otherAttack.length) buckets.push({ cards: otherAttack, weight: 1 });
  if (sameSupport.length) buckets.push({ cards: sameSupport, weight: 2 });
  if (otherSupport.length) buckets.push({ cards: otherSupport, weight: 1 });
  if (upgrades.length) buckets.push({ cards: upgrades, weight: 2 });

  if (buckets.length === 0) return null;
  const total = buckets.reduce((s, b) => s + b.weight, 0);
  let r = rng() * total;
  for (const bucket of buckets) {
    r -= bucket.weight;
    if (r <= 0) return bucket.cards[Math.floor(rng() * bucket.cards.length)]!;
  }
  return buckets[buckets.length - 1]!.cards[buckets[buckets.length - 1]!.cards.length - 1]!;
}

/**
 * Build three choices for the next level-up.
 *
 * Rules:
 *   1. Respect slot caps — if attack full, offers no new attack cards.
 *   2. Early-game guarantee: level-up count ≤ 3 always includes main-school attack.
 *      Also guarantee if < guarantee level AND we don't have a main attack yet.
 *   3. If pool is empty, offer heal/gold/essence.
 *
 * @param run Current run state.
 * @param config Offer weights and thresholds.
 * @param rng Deterministic RNG (usually run.rng).
 * @param book Full card table (injected from content layer).
 */
export function buildOffers(
  run: Run,
  config: OfferConfig,
  rng: () => number,
  book: readonly Card[],
): OfferChoice[] {
  const pool = buildOfferPool(run, config.slotCaps, book);

  if (isPoolEmpty(pool)) return buildFallbackOffers(rng);

  const excluded = new Set<string>();
  const choices: OfferChoice[] = [];

  const ups = levelUpCount(run);
  const hasMainAttack = hasMainSchoolAttack(run, config.mainSchool, book);
  // Early-game guarantee: only enforce if we don't already own a main-school attack.
  // The guarantee-level check still applies even into mid-game.
  const mustIncludeMainAttack = (!hasMainAttack && ups <= 3) || (!hasMainAttack && ups < config.mainAttackGuaranteeLevel);

  if (mustIncludeMainAttack) {
    const candidates = pool.availableNewCards.filter(
      c => c.school === config.mainSchool && c.slot === 'attack' && !excluded.has(c.id),
    );
    if (candidates.length > 0) {
      const pick = candidates[Math.floor(rng() * candidates.length)]!;
      excluded.add(pick.id);
      choices.push({ kind: 'card', card: pick, isUpgrade: false });
    } else {
      const fallback = pool.availableNewCards.find(c => !excluded.has(c.id))
        ?? pool.availableUpgrades.find(c => !excluded.has(c.id));
      if (fallback) {
        excluded.add(fallback.id);
        choices.push({ kind: 'card', card: fallback, isUpgrade: pool.availableUpgrades.includes(fallback) });
      }
    }
  }

  while (choices.length < 3) {
    const pick = weightedPick(pool, rng, config.mainSchool, excluded);
    if (!pick) break;
    excluded.add(pick.id);
    choices.push({ kind: 'card', card: pick, isUpgrade: pool.availableUpgrades.includes(pick) });
  }

  while (choices.length < 3) choices.push(buildFallbackChoice(rng));
  return choices;
}

function buildFallbackOffers(rng: () => number): OfferChoice[] {
  const schools = ['precision', 'barrage'];
  return [
    { kind: 'heal', amount: 15 },
    { kind: 'gold', amount: 25 },
    { kind: 'essence', school: schools[Math.floor(rng() * schools.length)]!, amount: 10 },
  ];
}

function buildFallbackChoice(rng: () => number): OfferChoice {
  const r = rng();
  if (r < 0.4) return { kind: 'heal', amount: 15 };
  if (r < 0.75) return { kind: 'gold', amount: 25 };
  return { kind: 'essence', school: 'precision', amount: 10 };
}
