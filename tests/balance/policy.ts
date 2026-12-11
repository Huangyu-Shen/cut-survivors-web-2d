// Balance-bot policy parameters (Area E plan U2/KTD9). These belong to the
// simulation, never to src/: the real app lets a human decide, the bot needs a
// fixed, reproducible rule. Changing a number here changes every gate result,
// so they are frozen together with tests/balance/gates.ts.

/** How the bot shops when the merchant is present. */
export interface ShopPolicy {
  /** Buy a heal when the hero is below this share of max HP. */
  healBelow: number;
  /** The most heals one visit may buy. */
  maxHeals: number;
  /** The most cards one visit may buy (a refresh grants a new budget). */
  maxBuys: number;
  /** The most shelf refreshes one visit may pay for. */
  maxRefreshes: number;
  /** The most paid card removals one visit may make (only when the deck is full). */
  maxDeletes: number;
  /** Gold kept back so a refresh never empties the purse. */
  refreshReserve: number;
}

/** A cautious shopper: tops up before the portal, keeps a reserve, never sweeps the shelf. */
export const SMART_SHOP: ShopPolicy = {
  healBelow: 0.95,
  maxHeals: 3,
  maxBuys: 2,
  maxRefreshes: 3,
  maxDeletes: 1,
  refreshReserve: 100,
};

/** Does nothing at the stall; used for the "never shops" comparison. */
export const NEVER_SHOP: ShopPolicy = {
  healBelow: 0,
  maxHeals: 0,
  maxBuys: 0,
  maxRefreshes: 0,
  maxDeletes: 0,
  refreshReserve: 0,
};

/** The most paid level-up rerolls one run allows, matching the app's reroll counter. */
export const MAX_LEVEL_REROLLS = 3;

/** Below this share of max HP the bot values a heal offer over a fresh support card. */
export const OFFER_HEAL_BELOW = 0.85;

/** Matrix seeds. Fixed so two runs of `npm run balance` are comparable (G8). */
export const MATRIX_SEEDS: readonly number[] = [1, 2, 3];

/** The seeds used for the six-school sampling per stance. */
export const SCHOOL_SEEDS: readonly number[] = [1, 2, 3];
