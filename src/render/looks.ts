// Which paper shape each enemy is cut as. The five chasers get a shape each, so the
// crowd reads at a glance (a splitter and the small shards it leaves share one); the other behaviours keep the look they had.
import { ORANGE, RED, SHAPES, WINE, outline, regular, star, type Point, type ShapeName } from '../core';
import { RENDER_LOOKS } from '../content';
import type { DebuffKind } from '../game';
import { fadePaper } from './batch/fade';

/** One shape per kind where the behaviour alone would make them look alike. */
const BY_KIND: Readonly<Record<string, ShapeName>> = { chaser: 'tri', dart: 'dart', tank: 'pent', splitter: 'plus', shard: 'plus' };
/** One enemy look per behaviour; unknown names fall back to the first. */
const BY_AI: Readonly<Record<string, ShapeName>> = { chase: 'tri', ranged: 'diamond', charge: 'arrow', ward: 'hex', bomb: 'star' };
const FALLBACK: ShapeName = 'tri';

/** The shape an enemy of this kind and behaviour is cut as. */
export function enemyShape(kind: string, ai: string | undefined): ShapeName {
  return BY_KIND[kind] ?? BY_AI[ai ?? ''] ?? FALLBACK;
}

/** The warm papers an enemy may be cut from, chosen by kind. */
const WARM = [RED, ORANGE, WINE] as const;

/** Enemy paper comes from the approved palette, chosen by kind so each kind keeps its colour. */
export function paper(kind: string): string {
  return WARM[[...kind].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % WARM.length]!;
}

/**
 * The paper an ordinary enemy is cut as (Area D KTD2): the same hue as its kind,
 * mixed toward the table paper by the data's fade share, so the crowd recedes.
 */
export function crowdPaper(kind: string): string {
  return fadePaper(paper(kind), RENDER_LOOKS.crowd.fade_share);
}

/** Card shapes minus the hero's and the BOSS's, so summons never wear those silhouettes. */
const SUMMON_SHAPES = (Object.keys(SHAPES) as ShapeName[]).filter(name => name !== 'hero' && name !== 'boss');

/** Stable hash of a summon kind; the same card always gets the same paper shape. */
function summonHash(kind: string): number {
  return [...kind].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) >>> 0, 7);
}

/**
 * The paper shape a summon of this kind is cut as (plan U13). Render owns this mapping:
 * the game layer never imports render, and the kind alone decides the look.
 */
export function summonShape(kind: string): ShapeName {
  return SUMMON_SHAPES[summonHash(kind) % SUMMON_SHAPES.length]!;
}

/** The four debuff silhouettes read as hex / diamond / pent / star (KTD12). */
export const DEBUFF_SHAPE: Readonly<Record<DebuffKind, ShapeName>> = {
  slow: 'hex', vulnerable: 'diamond', attackSlow: 'pent', pull: 'star',
};

/** The shape a debuff chip and the hero's foot paper use. */
export function debuffShape(kind: DebuffKind): ShapeName {
  return DEBUFF_SHAPE[kind];
}

/** One BOSS's three paper layers, cut to its own silhouette (KTD12). */
export interface BossPaperLayers {
  wine: readonly Point[];
  red: readonly Point[];
  ink: readonly Point[];
}

/** Each BOSS id keeps a distinct outline: the hunter a four-point blade star, the
 *  prism a long diamond over a triangle core, the core concentric octagons. */
export function bossLayers(id: string, radius: number): BossPaperLayers {
  switch (id) {
    case 'hunter':
      return {
        wine: star(4, radius * 1.25, radius * 0.55, 0),
        red: star(4, radius * 0.85, radius * 0.374, Math.PI / 4),
        ink: outline('diamond', radius * 0.38),
      };
    case 'prism':
      return {
        wine: SHAPES.diamond.map(([x, y]): Point => [x * radius, y * radius]),
        red: SHAPES.tri.map(([x, y]): Point => [x * radius * 0.68, y * radius * 0.68]),
        ink: SHAPES.tri.map(([x, y]): Point => [x * radius * 0.38, y * radius * 0.38]),
      };
    case 'core':
      return {
        wine: regular(8, radius * 1.05),
        red: regular(8, radius * 0.68),
        ink: regular(8, radius * 0.38),
      };
    default:
      return {
        wine: outline('boss', radius),
        red: outline('boss', radius * 0.68),
        ink: outline('boss', radius * 0.38),
      };
  }
}
