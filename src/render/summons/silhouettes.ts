// Silhouette guard (Area D plan KTD13): every figure's body-layer paper is
// rasterised to a small mask on the unit circle, so two summons that would read as
// the same blob fail a test instead of waiting for someone to notice on screen.
// Pure arithmetic, no canvas.
import type { Point } from '../../core';
import { SUMMON_LOOKS } from '../../content';
import { bodyPolys, type FigureSpec } from './figures';
import { reach, type Poly } from './parts';

/** Default mask edge in cells. */
export const MASK_SIZE = 32;

function inside(poly: Poly, x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i] as Point, [xj, yj] = poly[j] as Point;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/**
 * The polygons filled into a size×size grid over the unit square, after scaling the
 * whole outline so its farthest corner from the origin lies on the unit circle.
 * Cell value 1 means covered.
 */
export function maskOf(polys: readonly Poly[], size = MASK_SIZE): Uint8Array {
  const far = reach(polys) || 1, mask = new Uint8Array(size * size);
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const x = ((col + 0.5) / size) * 2 - 1, y = ((row + 0.5) / size) * 2 - 1;
      if (polys.some(poly => inside(poly, x * far, y * far))) mask[row * size + col] = 1;
    }
  }
  return mask;
}

/** The mask of one figure's body layer, with the default number of heads placed. */
export function silhouetteMask(figure: FigureSpec, size = MASK_SIZE, heads = SUMMON_LOOKS.states.default_heads): Uint8Array {
  return maskOf(bodyPolys(figure, heads), size);
}

/** Overlap of two masks: covered by both over covered by either; 1 is identical, 0 is disjoint. */
export function iou(a: Uint8Array, b: Uint8Array): number {
  let both = 0, either = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] && b[i]) both++;
    if (a[i] || b[i]) either++;
  }
  return either === 0 ? 0 : both / either;
}
