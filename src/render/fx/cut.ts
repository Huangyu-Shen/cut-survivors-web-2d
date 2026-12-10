// One piece of paper as PixiJS graphics: hand-cut outline and its shadow.
import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { rough, type Point } from '../../core';
import { pieceHollow } from '../horde/paper';

/**
 * A piece lifted off the table by lift, drawn around its own origin. Turn it
 * with turn, so the shadow keeps falling to the same side.
 */
export function cut(points: readonly Point[], color: string, lift = 6, jag = 1.2): Container {
  const edge = rough(points, jag).flat(), node = new Container();
  const shadow = new Graphics().poly(edge).fill({ color: '#372612', alpha: 0.24 });
  shadow.position.set(lift * 0.75, lift);
  shadow.visible = lift > 0;
  node.addChild(shadow, new Graphics().poly(edge).fill(color));
  return node;
}

function signedArea(poly: readonly Point[]): number {
  let sum = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    sum += poly[j]![0] * poly[i]![1] - poly[i]![0] * poly[j]![1];
  }
  return sum * 0.5;
}

function polyWinding(px: number, py: number, poly: readonly Point[]): number {
  let w = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [x1, y1] = poly[j]!;
    const [x2, y2] = poly[i]!;
    if (y1 <= py) {
      if (y2 > py && (x2 - x1) * (py - y1) - (px - x1) * (y2 - y1) > 0) w++;
    } else if (y2 <= py && (x2 - x1) * (py - y1) - (px - x1) * (y2 - y1) < 0) {
      w--;
    }
  }
  return w;
}

/** Picks a point strictly inside poly (falling back to pts[0]) so boundary-touching holes still classify cleanly. */
function interiorSample(poly: readonly Point[]): Point {
  const [x0, y0] = poly[0]!;
  let sx = 0;
  let sy = 0;
  for (const [x, y] of poly) { sx += x; sy += y; }
  const cx = sx / poly.length;
  const cy = sy / poly.length;
  if (polyWinding(cx, cy, poly) !== 0) return [cx, cy];
  return [x0, y0];
}

export interface HollowGroup {
  outer: number[];
  holes: number[][];
}

/**
 * Groups compound subpaths into nonzero-rule solid contours paired with their
 * direct holes so Pixi cuts every hole accurately (including solid islands
 * inside holes, which become separate outer groups).
 */
export function groupHollowPaths(polys: readonly Point[][], jag = 1.2): HollowGroup[] {
  const items = polys
    .filter(p => p.length >= 3)
    .map(p => ({ pts: p, area: signedArea(p), sample: interiorSample(p) }))
    .filter(item => Math.abs(item.area) > 1e-6);
  const parents = items.map(() => -1);
  for (let i = 0; i < items.length; i++) {
    const [px, py] = items[i]!.sample;
    let best = -1;
    let bestAbs = Infinity;
    for (let j = 0; j < items.length; j++) {
      if (i === j) continue;
      const absJ = Math.abs(items[j]!.area);
      if (absJ > Math.abs(items[i]!.area) && absJ < bestAbs && polyWinding(px, py, items[j]!.pts) !== 0) {
        best = j;
        bestAbs = absJ;
      }
    }
    parents[i] = best;
  }
  const winding = items.map((_, i) => {
    let w = 0;
    for (let cur = i; cur !== -1; cur = parents[cur]!) w += items[cur]!.area > 0 ? 1 : -1;
    return w;
  });
  const edges = items.map(item => rough(item.pts, jag).flat());
  const groups: HollowGroup[] = [];
  for (let i = 0; i < items.length; i++) {
    const parentW = parents[i] === -1 ? 0 : winding[parents[i]!]!;
    if (winding[i] !== 0 && parentW === 0) {
      const holes: number[][] = [];
      for (let j = 0; j < items.length; j++) {
        if (parents[j] === i && winding[j] === 0) holes.push(edges[j]!);
      }
      groups.push({ outer: edges[i]!, holes });
    }
  }
  return groups;
}

/**
 * cut() for a compound silhouette: in the browser, bakes once via Canvas 2D's
 * exact SVG `nonzero` fill (`pieceHollow`) so every icon — including multi-hole
 * and self-crossing subpaths — keeps its holes open; falls back to grouped
 * Pixi `.cut()` Graphics in headless Node tests (M2 review P1-A).
 */
export function cutHollow(polys: readonly Point[][], color: string, lift = 6, jag = 1.2): Container {
  const node = new Container();
  if (typeof document !== 'undefined') {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const poly of polys) {
      for (const [x, y] of poly) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
    if (Number.isFinite(minX)) {
      const pad = Math.ceil(Math.max(lift, jag) + 4);
      const scale = 2;
      const w = Math.max(1, Math.ceil(maxX - minX + pad * 2));
      const h = Math.max(1, Math.ceil(maxY - minY + pad * 2));
      const canvas = document.createElement('canvas');
      canvas.width = w * scale;
      canvas.height = h * scale;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.scale(scale, scale);
        ctx.translate(pad - minX, pad - minY);
        pieceHollow(ctx, polys, color, lift, jag);
        const sprite = new Sprite(Texture.from(canvas));
        sprite.scale.set(1 / scale);
        sprite.position.set(minX - pad, minY - pad);
        node.addChild(sprite);
        return node;
      }
    }
  }
  const groups = groupHollowPaths(polys, jag);
  const draw = (style: { color: string; alpha?: number } | string): Graphics => {
    const g = new Graphics();
    for (const group of groups) {
      g.poly(group.outer, true).fill(style);
      for (const hole of group.holes) g.poly(hole, true).cut();
    }
    return g;
  };
  const shadow = draw({ color: '#372612', alpha: 0.24 });
  shadow.position.set(lift * 0.75, lift);
  shadow.visible = lift > 0;
  node.addChild(shadow, draw(color));
  return node;
}

/** Turns a piece made by cut, leaving its shadow on the same side. */
export function turn(piece: Container, angle: number): void {
  for (const child of piece.children) child.rotation = angle;
}

/** Overshoots and settles; k from 0 to 1. */
export const easeBack = (k: number): number => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
/** Fast then slow; k from 0 to 1. */
export const easeOut = (k: number): number => 1 - (1 - k) ** 3;
