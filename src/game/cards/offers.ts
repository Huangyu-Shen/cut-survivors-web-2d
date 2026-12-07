// Three-of-a-kind offer pool for level-up. Respects slot caps,
// school bias, and guarantees from the plan.
import type { Card, OfferTuning } from '../../content';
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
  tuning?: OfferTuning;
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
  weights: OfferTuning['poolWeights'],
): Card | null {
  const buckets: { cards: Card[]; weight: number }[] = [];
  const newCards = pool.availableNewCards.filter(c => !excludedIds.has(c.id));
  const upgrades = pool.availableUpgrades.filter(c => !excludedIds.has(c.id));

  const sameAttack = newCards.filter(c => c.school === mainSchool && c.slot === 'attack');
  const otherAttack = newCards.filter(c => c.school !== mainSchool && c.slot === 'attack');
  const sameSupport = newCards.filter(c => c.school === mainSchool && c.slot === 'support');
  const otherSupport = newCards.filter(c => c.school !== mainSchool && c.slot === 'support');

  if (sameAttack.length) buckets.push({ cards: sameAttack, weight: weights.newSameSchoolAttack });
  if (otherAttack.length) buckets.push({ cards: otherAttack, weight: weights.newOtherSchoolAttack });
  if (sameSupport.length) buckets.push({ cards: sameSupport, weight: weights.newSameSchoolSupport });
  if (otherSupport.length) buckets.push({ cards: otherSupport, weight: weights.newOtherSchoolSupport });
  if (upgrades.length) buckets.push({ cards: upgrades, weight: weights.upgradeOwned });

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
 * Build offer choices for the next level-up.
 *
 * Rules:
 *   1. Respect slot caps — if attack full, offers no new attack cards.
 *   2. Early-game guarantee: level-up count ≤ earlyGuaranteeUps always includes main-school attack.
 *   3. If pool is empty, offer heal/gold/main-school essence (R28).
 */
export function buildOffers(
  run: Run,
  config: OfferConfig,
  rng: () => number,
  book: readonly Card[],
): OfferChoice[] {
  const tuning = config.tuning ?? run.offerTuning;
  if (!tuning) throw new Error('offerTuning is required on Run or OfferConfig');
  // Luck widens the roll, capped so the choice screen never overflows its layout.
  const offerCount = Math.min(tuning.maxCount, tuning.count + run.bonuses.offerBonus);
  const pool = buildOfferPool(run, config.slotCaps, book);

  if (isPoolEmpty(pool)) return buildFallbackOffers(config.mainSchool, tuning);

  const excluded = new Set<string>();
  const choices: OfferChoice[] = [];

  const ups = levelUpCount(run);
  const hasMainAttack = hasMainSchoolAttack(run, config.mainSchool, book);
  const mustIncludeMainAttack = (!hasMainAttack && ups <= tuning.earlyGuaranteeUps) || (!hasMainAttack && ups < config.mainAttackGuaranteeLevel);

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

  while (choices.length < offerCount) {
    const pick = weightedPick(pool, rng, config.mainSchool, excluded, tuning.poolWeights);
    if (!pick) break;
    excluded.add(pick.id);
    choices.push({ kind: 'card', card: pick, isUpgrade: pool.availableUpgrades.includes(pick) });
  }

  while (choices.length < offerCount) choices.push(buildFallbackChoice(rng, config.mainSchool, tuning));
  return choices;
}

function buildFallbackOffers(mainSchool: string, tuning: OfferTuning): OfferChoice[] {
  return [
    { kind: 'heal', amount: tuning.fallbackHeal },
    { kind: 'gold', amount: tuning.fallbackGold },
    { kind: 'essence', school: mainSchool, amount: tuning.fallbackEssence },
  ];
}

function buildFallbackChoice(rng: () => number, mainSchool: string, tuning: OfferTuning): OfferChoice {
  const [wHeal, wGold] = tuning.fallbackWeights;
  const r = rng();
  if (r < wHeal) return { kind: 'heal', amount: tuning.fallbackHeal };
  if (r < wGold) return { kind: 'gold', amount: tuning.fallbackGold };
  return { kind: 'essence', school: mainSchool, amount: tuning.fallbackEssence };
}
