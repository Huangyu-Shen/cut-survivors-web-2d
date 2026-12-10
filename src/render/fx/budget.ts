// How much of the screen the player's own large effects may fill (Area G R4/R5).
// Each one claims room by its area; past the limit new ones are drawn fainter
// (explosions also smaller), and the ones around the hero fade further. Pure
// arithmetic: the effect pools ask, nothing here draws.
import type { BudgetLooks } from '../../content';

/** The effects large enough to count. */
export type BigKind = 'blast' | 'impact' | 'pulse' | 'ring' | 'strike' | 'markBurst';

/** Only explosions shrink: the others draw the reach of a hit, which must stay true (Area F). */
const SHRINKS: Readonly<Record<BigKind, boolean>> = {
  blast: true, impact: true, pulse: false, ring: false, strike: false, markBurst: false,
};

/** One effect's share of the screen, held until it ends. */
export interface Claim {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly cost: number;
  /** Multiplies the effect's own opacity and size, fixed when it was admitted. */
  readonly fade: number;
  readonly size: number;
  held: boolean;
}

/** What the last frame's large effects looked like, for the stress evidence. */
export interface BudgetStats {
  /** Large effects playing now. */
  big: number;
  /** Their summed cost. */
  load: number;
  /** Effects admitted over the limit since startup. */
  hits: number;
  /** Mean final opacity of the effects beside the hero, and the same before the hero's dimming. */
  nearCount: number;
  nearAlpha: number;
  nearAlphaUndimmed: number;
}

export interface Budget {
  /** Where the hero is and how much of the world is on screen around them. */
  focus(x: number, y: number, width: number, height: number): void;
  admit(kind: BigKind, x: number, y: number, r: number): Claim;
  /** Gives the room back; releasing twice does nothing. */
  release(claim: Claim): void;
  /** The opacity to draw this frame, from the effect's own animation. */
  alpha(claim: Claim, own: number): number;
  /** The same for an effect already on screen, entered in this frame's record. */
  aged(claim: Claim, own: number): number;
  /** How long a large effect plays. */
  life(seconds: number): number;
  /** Starts a new frame's record of the effects beside the hero. */
  frame(): void;
  stats(): BudgetStats;
}

const lerp = (from: number, to: number, k: number): number => from + (to - from) * k;

export function makeBudget(look: BudgetLooks, reducedMotion: boolean): Budget {
  const limit = reducedMotion ? look.reduced_limit : look.limit;
  let hero: { x: number; y: number; halfW: number; halfH: number } | null = null;
  let big = 0, load = 0, hits = 0;
  let nearCount = 0, nearSum = 0, nearUndimmed = 0;

  /** How far the effect's inner half is from the hero. */
  const away = (c: { x: number; y: number; r: number }): number =>
    hero ? Math.max(0, Math.hypot(c.x - hero.x, c.y - hero.y) - c.r * 0.5) : Infinity;

  function alpha(claim: Claim, own: number, record: boolean): number {
    const undimmed = own * claim.fade, d = away(claim);
    const near = load > limit
      ? lerp(look.near_alpha, 1, Math.min(1, Math.max(0, (d - look.near_radius) / look.near_fade)))
      : 1;
    if (record && d < look.near_radius) {
      nearCount++;
      nearSum += undimmed * near;
      nearUndimmed += undimmed;
    }
    return undimmed * near;
  }

  return {
    focus(x, y, width, height) { hero = { x, y, halfW: width / 2, halfH: height / 2 }; },
    admit(kind, x, y, r) {
      const seen = !hero || (Math.abs(x - hero.x) <= hero.halfW && Math.abs(y - hero.y) <= hero.halfH);
      const cost = seen ? Math.min(look.cost_max, Math.max(look.cost_min, (r / look.ref_radius) ** 2)) : 0;
      load += cost;
      big++;
      const k = load > limit ? limit / load : 1;
      if (k < 1) hits++;
      return { x, y, r, cost, fade: lerp(look.alpha_floor, 1, k), size: SHRINKS[kind] ? lerp(look.size_floor, 1, k) : 1, held: true };
    },
    release(claim) {
      if (!claim.held) return;
      claim.held = false;
      big--;
      // Sums of fractions drift; an empty screen is exactly empty.
      load = big ? load - claim.cost : 0;
    },
    alpha: (claim, own) => alpha(claim, own, false),
    aged: (claim, own) => alpha(claim, own, true),
    life: seconds => (reducedMotion ? seconds * look.reduced_life : seconds),
    frame() { nearCount = 0; nearSum = 0; nearUndimmed = 0; },
    stats: () => ({
      big, load, hits, nearCount,
      nearAlpha: nearCount ? nearSum / nearCount : 0,
      nearAlphaUndimmed: nearCount ? nearUndimmed / nearCount : 0,
    }),
  };
}
