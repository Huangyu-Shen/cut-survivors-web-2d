// The shapes of dangerous ground. One description serves the warning drawn on
// the table and the hit test, so what is shown is what hurts (plan KTD4).
import type { Point } from './shapes';

export type Hazard =
  | { kind: 'circle'; x: number; y: number; r: number }
  /** A band of the given width around radius r; gaps are [centre angle, angle across]. */
  | { kind: 'ring'; x: number; y: number; r: number; width: number; gaps: readonly (readonly [number, number])[] }
  | { kind: 'line'; x: number; y: number; angle: number; length: number; width: number }
  | { kind: 'cone'; x: number; y: number; angle: number; spread: number; r: number };

const TAU = Math.PI * 2;

function arc(x: number, y: number, r: number, from: number, to: number): Point[] {
  const n = Math.max(2, Math.ceil(Math.abs(to - from) / 0.2));
  return Array.from({ length: n + 1 }, (_, i): Point => {
    const a = from + ((to - from) * i) / n;
    return [x + Math.cos(a) * r, y + Math.sin(a) * r];
  });
}

/**
 * The hazard as polygons. With fill below 1 the inside has only grown that far,
 * which is how a warning shows the time left.
 */
export function hazardPolygons(h: Hazard, fill = 1): Point[][] {
  if (h.kind === 'circle') return [arc(h.x, h.y, h.r * fill, 0, TAU).slice(1)];
  if (h.kind === 'cone') return [[[h.x, h.y], ...arc(h.x, h.y, h.r * fill, h.angle - h.spread / 2, h.angle + h.spread / 2)]];
  if (h.kind === 'line') {
    const c = Math.cos(h.angle), s = Math.sin(h.angle), half = (h.width / 2) * fill;
    const at = (along: number, across: number): Point => [h.x + c * along - s * across, h.y + s * along + c * across];
    return [[at(0, -half), at(h.length, -half), at(h.length, half), at(0, half)]];
  }
  const half = (h.width / 2) * fill;
  const gaps = h.gaps.map(([a, size]) => [(((a - size / 2) % TAU) + TAU) % TAU, size] as const).sort((a, b) => a[0] - b[0]);
  const bands = gaps.length
    ? gaps.map(([from, size], i) => [from + size, gaps[(i + 1) % gaps.length]![0] + (i + 1 === gaps.length ? TAU : 0)] as const)
    : [[0, TAU] as const];
  return bands.map(([from, to]) => [...arc(h.x, h.y, h.r + half, from, to), ...arc(h.x, h.y, h.r - half, to, from)]);
}
