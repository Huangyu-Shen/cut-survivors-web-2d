// The pieces a summon is cut from (Area D plan KTD10): layered paper parts with
// their geometry in figure units (one unit is one default summon radius, +x is
// the way the figure faces). Pure helpers only; baking and drawing live in
// figure.ts so the geometry here can be measured without a canvas.
import { regular, type Point } from '../../core';

/** Which sheet of paper the part belongs to; the draw order is shadow, body, detail, fx. */
export type PartLayer = 'shadow' | 'body' | 'detail' | 'fx';
/** How the part answers the figure's facing: turns with it, stays upright on screen, or stays on the ground. */
export type Follow = 'facing' | 'upright' | 'fixed';
/** The paper a part is cut from; the camp's table turns the role into a palette colour. */
export type Role = 'body' | 'trim' | 'shade' | 'accent' | 'mark';
/** One polygon in figure units. */
export type Poly = readonly Point[];

/** The layers in the order they are drawn. */
export const LAYERS: readonly PartLayer[] = ['shadow', 'body', 'detail', 'fx'];
/** Follow values a part may take. */
export const FOLLOWS: readonly Follow[] = ['facing', 'upright', 'fixed'];

/** One layered piece of a figure. Its polygons are relative to `at`, which is also its pivot. */
export interface PartSpec {
  id: string;
  layer: PartLayer;
  follow: Follow;
  role: Role;
  polys: readonly Poly[];
  /** Where the part's origin sits, in figure units. */
  at: Point;
  /** Opacity of the paper, 0–1. */
  alpha: number;
  /** The animation handle: figurePose moves every part with the same tag together. */
  tag?: string;
  /** A head-like part drawn once per head around the figure (the three-headed hound). */
  repeat?: 'heads';
  /** The part that gets the camp's edge paper and, on the enemy side, the serrated base and cuts. */
  main?: boolean;
}

/** Defaults for a part: faces with the figure, fully opaque, at the origin. */
export function part(id: string, layer: PartLayer, role: Role, polys: readonly Poly[], extra: Partial<PartSpec> = {}): PartSpec {
  return { id, layer, follow: 'facing', role, polys, at: [0, 0], alpha: 1, ...extra };
}

/** How far each layer is lifted off the table, in logical pixels, so its paper shadow falls under it. */
export const LIFT: Readonly<Record<PartLayer, number>> = { shadow: 0, body: 3, detail: 1, fx: 0 };
/** Edge roughness of a cut, in logical pixels: thin pieces cut cleaner than broad ones. */
export const JAG = { broad: 1, fine: 0.45 } as const;

/** A circle of radius r. */
export function circle(r: number, n = 16): Poly {
  return regular(n, r, 0);
}

/** An ellipse with half-widths rx and ry. */
export function ellipse(rx: number, ry: number, n = 16): Poly {
  return regular(n, 1, 0).map(([x, y]): Point => [x * rx, y * ry]);
}

/** An axis-aligned rectangle from corner (x0, y0) to (x1, y1). */
export function rect(x0: number, y0: number, x1: number, y1: number): Poly {
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}

/** A thin straight strip from a to b of width w. */
export function limb(a: Point, b: Point, w: number): Poly {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, nx = (-dy / d) * (w / 2), ny = (dx / d) * (w / 2);
  return [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]];
}

/** The polygon moved by (x, y). */
export function shift(poly: Poly, x: number, y: number): Poly {
  return poly.map(([px, py]): Point => [px + x, py + y]);
}

/** The polygon turned by a radians around the origin. */
export function turnPoly(poly: Poly, a: number): Poly {
  const c = Math.cos(a), s = Math.sin(a);
  return poly.map(([x, y]): Point => [x * c - y * s, x * s + y * c]);
}

/** The polygon scaled by k around the origin. */
export function grow(poly: Poly, k: number): Poly {
  return poly.map(([x, y]): Point => [x * k, y * k]);
}

/** The polygon flipped across the x axis (left becomes right). */
export function mirror(poly: Poly): Poly {
  return poly.map(([x, y]): Point => [x, -y]).reverse();
}

/** The mean of a polygon's corners. */
export function centre(poly: Poly): Point {
  const n = poly.length || 1;
  return [poly.reduce((s, p) => s + p[0], 0) / n, poly.reduce((s, p) => s + p[1], 0) / n];
}

/** The farthest corner from the origin. */
export function reach(polys: readonly Poly[]): number {
  return Math.max(0, ...polys.flatMap(poly => poly.map(([x, y]) => Math.hypot(x, y))));
}

/** True when any polygon of the part is a thin strip (under a third of a unit across), which wants a finer cut. */
export function slender(polys: readonly Poly[]): boolean {
  return polys.some(poly => {
    const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
    return Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) < 0.35;
  });
}

/**
 * The polygon cut with saw teeth, as the enemy's red paper edge: every edge is
 * split in two and the midpoints pushed out by `tooth` of the way from the centre.
 */
export function zigzag(poly: Poly, scale: number, tooth: number): Poly {
  const [cx, cy] = centre(poly), out: Point[] = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length]!;
    out.push([cx + (p[0] - cx) * scale, cy + (p[1] - cy) * scale]);
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    out.push([cx + (mx - cx) * (scale + tooth), cy + (my - cy) * (scale + tooth)]);
  });
  return out;
}
