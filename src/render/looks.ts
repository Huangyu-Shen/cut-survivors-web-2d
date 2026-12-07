// Which paper shape each enemy is cut as. The five chasers get a shape each, so the
// crowd reads at a glance (a splitter and the small shards it leaves share one); the other behaviours keep the look they had.
import type { ShapeName } from '../core';

/** One shape per kind where the behaviour alone would make them look alike. */
const BY_KIND: Readonly<Record<string, ShapeName>> = { chaser: 'tri', dart: 'dart', tank: 'pent', splitter: 'plus', shard: 'plus' };
/** One enemy look per behaviour; unknown names fall back to the first. */
const BY_AI: Readonly<Record<string, ShapeName>> = { chase: 'tri', ranged: 'diamond', charge: 'arrow', ward: 'hex', bomb: 'star' };
const FALLBACK: ShapeName = 'tri';

/** The shape an enemy of this kind and behaviour is cut as. */
export function enemyShape(kind: string, ai: string | undefined): ShapeName {
  return BY_KIND[kind] ?? BY_AI[ai ?? ''] ?? FALLBACK;
}

/** Kinds that carry a dark core, so heavy ones read apart from light ones. */
export const HEAVY_KINDS: ReadonlySet<string> = new Set(['tank']);
