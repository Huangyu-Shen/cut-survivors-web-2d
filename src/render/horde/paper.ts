// Cut-paper drawing on a 2D canvas: shapes with hand-cut edges, folds and
// shadows, after art/horde-readability-sketch.html, mode 2. Used once, to paint
// the atlas; nothing here runs during battle.
import { makeRng } from '../../core';

export type Point = readonly [number, number];

const TAU = Math.PI * 2;

/** A regular polygon of n corners and radius r, its first corner at angle a. */
export function ring(n: number, r: number, a = -Math.PI / 2): Point[] {
  return Array.from({ length: n }, (_, i): Point => [Math.cos(a + (TAU * i) / n) * r, Math.sin(a + (TAU * i) / n) * r]);
}

/** The points scaled by s, turned by a and moved by (x, y). */
export function place(points: readonly Point[], a = 0, s = 1, x = 0, y = 0): Point[] {
  const c = Math.cos(a) * s, n = Math.sin(a) * s;
  return points.map(([px, py]): Point => [x + px * c - py * n, y + px * n + py * c]);
}

/** A fixed value from 0 to 1 for n, so an edge is cut the same way every time. */
function jitter(n: number): number {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/** The outline with its long edges broken into slightly uneven cuts of up to by. */
function rough(points: readonly Point[], by: number): Point[] {
  const out: Point[] = [];
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length]!;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(length / 14));
    for (let k = 0; k < n; k++) {
      const t = k / n, h = i * 31 + k * 7 + Math.round(length / 3) * 13;
      out.push([a[0] + (b[0] - a[0]) * t + (jitter(h) - 0.5) * 2 * by, a[1] + (b[1] - a[1]) * t + (jitter(h + 1) - 0.5) * 2 * by]);
    }
  });
  return out;
}

function trace(c: CanvasRenderingContext2D, points: readonly Point[]): void {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
}

/** Fills a plain polygon. */
export function fill(c: CanvasRenderingContext2D, points: readonly Point[], color: string): void {
  trace(c, points);
  c.fillStyle = color;
  c.fill();
}

/** Traces every outline into one path and fills it with the nonzero rule, so
 *  compound silhouettes keep their holes open (review P1-1). */
function fillHollow(c: CanvasRenderingContext2D, outlines: readonly Point[][], color: string): void {
  c.beginPath();
  for (const points of outlines) {
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
  }
  c.fillStyle = color;
  c.fill('nonzero');
}

/** One piece of paper: a hand-cut outline lifted off the table by lift, with its shadow. */
export function piece(c: CanvasRenderingContext2D, points: readonly Point[], color: string, lift: number, cut: number): void {
  const outline = rough(points, cut);
  const shifted = (dx: number, dy: number): Point[] => outline.map(([x, y]): Point => [x + dx, y + dy]);
  if (lift > 0) {
    fill(c, shifted(lift * 0.75, lift), 'rgba(55,38,18,.20)');
    if (lift > 4) fill(c, shifted(lift * 0.5, lift * 0.68), 'rgba(55,38,18,.11)');
  }
  fill(c, outline, color);
}

/** piece() for a compound silhouette: all subpaths in one fill, holes kept open. */
export function pieceHollow(c: CanvasRenderingContext2D, polys: readonly Point[][], color: string, lift: number, cut: number): void {
  const outlines = polys.map(points => rough(points, cut));
  const shifted = (dx: number, dy: number): Point[][] => outlines.map(outline => outline.map(([x, y]): Point => [x + dx, y + dy]));
  if (lift > 0) {
    fillHollow(c, shifted(lift * 0.75, lift), 'rgba(55,38,18,.20)');
    if (lift > 4) fillHollow(c, shifted(lift * 0.5, lift * 0.68), 'rgba(55,38,18,.11)');
  }
  fillHollow(c, outlines, color);
}

/** Paints the paper table: its colour and grain over width by height. */
export function table(c: CanvasRenderingContext2D, width: number, height: number): void {
  c.fillStyle = '#EDE6D6';
  c.fillRect(0, 0, width, height);
  const rng = makeRng(7), specks = Math.round((width * height) / 18);
  for (let i = 0; i < specks; i++) {
    c.fillStyle = rng() < 0.5 ? `rgba(90,70,45,${0.03 + rng() * 0.08})` : `rgba(255,255,255,${0.2 + rng() * 0.4})`;
    c.fillRect(rng() * width, rng() * height, 0.6 + rng() * 1.6, 0.6 + rng() * 0.6);
  }
}
