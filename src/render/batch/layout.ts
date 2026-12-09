// Packing every baked frame onto one atlas sheet, and the cell sizes the crowd,
// pickups and enemy shots are painted at (Area D plan KTD3/KTD5). Pure: the
// shelf packing and the budget are testable in Node, before any canvas exists.
import { SHAPES, type ShapeName } from '../../core';
import type { EnemyDef } from '../../content';

/** One frame cell's size in logical pixels. */
export interface CellSize {
  readonly width: number;
  readonly height: number;
}

/** Where a cell landed on the sheet, in device pixels. */
export interface Placement {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The finished shelf packing: every placement, and whether all cells fit. */
export interface AtlasPlan {
  readonly placements: readonly Placement[];
  readonly fits: boolean;
}

/** Gap between cells on the sheet, in device pixels. */
const GAP = 2;

/**
 * Packs the cells onto a `side` × `side` sheet at `scale` device pixels per logical
 * pixel, shelf by shelf. Cells that would leave the sheet make `fits` false; the
 * ones already placed are still returned.
 *
 * @example
 * planAtlas([{ width: 40, height: 40 }], 2, 2048); // one 80×80 placement
 */
export function planAtlas(cells: readonly CellSize[], scale: number, side: number): AtlasPlan {
  const placements: Placement[] = [];
  let left = 0, top = 0, shelf = 0, fits = true;
  for (const cell of cells) {
    const width = Math.ceil(cell.width * scale), height = Math.ceil(cell.height * scale);
    if (left + width > side) { left = 0; top += shelf + GAP; shelf = 0; }
    if (top + height > side) { fits = false; break; }
    placements.push({ x: left, y: top, width, height });
    left += width + GAP;
    shelf = Math.max(shelf, height);
  }
  return { placements, fits };
}

/** The furthest point of a unit paper shape from its centre. */
export function shapeReach(shape: ShapeName): number {
  return SHAPES[shape].reduce((far, [x, y]) => Math.max(far, Math.hypot(x, y)), 0);
}

/**
 * The logical side of one enemy frame's cell: twice the furthest point of the
 * drawn body (drawn radius = collision radius × body scale), plus the paper lift
 * and a cut margin.
 */
export function crowdCellSide(def: EnemyDef, bodyScale: number, lift: number, shape: ShapeName, margin = 2): number {
  const reach = shapeReach(shape) * def.radius * bodyScale;
  return Math.ceil(2 * (reach + lift + margin));
}

/**
 * How many flash frames a shape is baked at, out of `facings`. A flash frame has no
 * fold, so plus and star keep their 4-fold symmetry and need only a quarter.
 */
export function flashFrames(shape: ShapeName, facings: number): number {
  return shape === 'plus' || shape === 'star' ? Math.max(1, Math.round(facings / 4)) : facings;
}

/** The cell side (logical px) of one enemy shot frame. */
export const FOE_SHOT_SIDE = 44;
/** The cell sides (logical px) of the pickup pieces: the xp shard, one coin frame, a card-face drop. */
export const PICKUP_SIDES = { xp: 30, gold: 40, card: 50 } as const;
