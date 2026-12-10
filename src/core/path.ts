// Flatten an SVG path `d` string into paper polygons (plan U11/KTD11). Game-icons
// paths carry curves and arcs; the battle draws them as cut polygons through the
// same data both in the Pixi figures and in the batch atlas, and the silhouette
// tests mask the very same outlines. Pure math, no canvas, no DOM.
import type { Point } from './shapes';

type Cursor = { x: number; y: number; sx: number; sy: number; px: number; py: number; cx: number; cy: number };
type Vec = { x: number; y: number };

const NUM = /-?\d*\.?\d+(?:e[-+]?\d+)?/gi;

/** The numbers following one path command, in file order. */
function numbers(chunk: string): number[] {
  return [...chunk.matchAll(NUM)].map(m => Number(m[0]));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Sample one cubic span into line segments, dense enough to hug the curve. */
function cubic(out: Vec[], x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, steps: number): void {
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    out.push({
      x: u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
      y: u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3,
    });
  }
}

function stepsFor(...pairs: [number, number][]): number {
  let length = 0;
  for (let i = 1; i < pairs.length; i++) length += Math.hypot(pairs[i]![0] - pairs[i - 1]![0], pairs[i]![1] - pairs[i - 1]![1]);
  return Math.max(2, Math.ceil(length / 14));
}

/** Sample one elliptical arc span (SVG endpoint parameterization) into segments. */
function arc(out: Vec[], x0: number, y0: number, rx: number, ry: number, rot: number, large: number, sweep: number, x: number, y: number): void {
  if (rx === 0 || ry === 0) {
    out.push({ x, y });
    return;
  }
  const phi = (rot * Math.PI) / 180, cosPhi = Math.cos(phi), sinPhi = Math.sin(phi);
  const dx2 = (x0 - x) / 2, dy2 = (y0 - y) / 2;
  const x1p = cosPhi * dx2 + sinPhi * dy2, y1p = -sinPhi * dx2 + cosPhi * dy2;
  let rx0 = Math.abs(rx), ry0 = Math.abs(ry);
  const lambda = (x1p * x1p) / (rx0 * rx0) + (y1p * y1p) / (ry0 * ry0);
  if (lambda > 1) {
    const scale = Math.sqrt(lambda);
    rx0 *= scale;
    ry0 *= scale;
  }
  const numer = rx0 * rx0 * ry0 * ry0 - rx0 * rx0 * y1p * y1p - ry0 * ry0 * x1p * x1p;
  const denom = rx0 * rx0 * y1p * y1p + ry0 * ry0 * x1p * x1p;
  const coef = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, numer / denom));
  const cxp = (coef * rx0 * y1p) / ry0, cyp = (-coef * ry0 * x1p) / rx0;
  const cx = cosPhi * cxp - sinPhi * cyp + (x0 + x) / 2, cy = sinPhi * cxp + cosPhi * cyp + (y0 + y) / 2;
  const unit = (ux: number, uy: number, vx: number, vy: number): number => {
    const dot = ux * vx + uy * vy, len = Math.hypot(ux, uy) * Math.hypot(vx, vy);
    return Math.sign(ux * vy - uy * vx) * Math.acos(Math.min(1, Math.max(-1, dot / (len || 1))));
  };
  const theta1 = unit(1, 0, (x1p - cxp) / rx0, (y1p - cyp) / ry0);
  let delta = unit((x1p - cxp) / rx0, (y1p - cyp) / ry0, (-x1p - cxp) / rx0, (-y1p - cyp) / ry0);
  if (sweep === 0 && delta > 0) delta -= 2 * Math.PI;
  if (sweep === 1 && delta < 0) delta += 2 * Math.PI;
  const steps = Math.max(2, Math.ceil(Math.abs(delta) / (Math.PI / 8)));
  for (let i = 1; i <= steps; i++) {
    const theta = theta1 + (delta * i) / steps;
    out.push({
      x: cosPhi * rx0 * Math.cos(theta) - sinPhi * ry0 * Math.sin(theta) + cx,
      y: sinPhi * rx0 * Math.cos(theta) + cosPhi * ry0 * Math.sin(theta) + cy,
    });
  }
}

/**
 * Flatten one SVG path `d` string into closed paper polygons (one per subpath).
 * Throws on a command it cannot cut — an unknown command must never pass silently.
 */
export function flattenPath(d: string): Point[][] {
  const parts = d.match(/[a-zA-Z][^a-zA-Z]*/g);
  if (!parts) throw new Error(`flattenPath: no path commands in "${d.slice(0, 40)}…"`);
  const out: Vec[][] = [];
  let poly: Vec[] = [];
  const cur: Cursor = { x: 0, y: 0, sx: 0, sy: 0, px: 0, py: 0, cx: 0, cy: 0 };
  /** The kind of curve the previous command drew: S/T may only reflect its control. */
  let refl: 'cubic' | 'quad' | null = null;
  const commit = (): void => {
    if (poly.length > 2) out.push(poly);
    poly = [];
  };
  for (const part of parts) {
    const cmd = part[0]!;
    const args = numbers(part.slice(1));
    const rel = cmd === cmd.toLowerCase();
    const at = (i: number, base: number): number => (rel ? base + args[i]! : args[i]!);
    switch (cmd.toUpperCase()) {
      case 'M': {
        commit();
        for (let i = 0; i + 1 < args.length; i += 2) {
          const x = at(i, cur.x), y = at(i + 1, cur.y);
          if (i > 0) poly.push({ x, y });
          else {
            cur.sx = x;
            cur.sy = y;
            poly = [{ x, y }];
          }
          cur.x = x;
          cur.y = y;
        }
        refl = null;
        break;
      }
      case 'L': {
        for (let i = 0; i + 1 < args.length; i += 2) {
          cur.x = at(i, cur.x);
          cur.y = at(i + 1, cur.y);
          poly.push({ x: cur.x, y: cur.y });
        }
        refl = null;
        break;
      }
      case 'H':
        for (const v of args) {
          cur.x = rel ? cur.x + v : v;
          poly.push({ x: cur.x, y: cur.y });
        }
        refl = null;
        break;
      case 'V':
        for (const v of args) {
          cur.y = rel ? cur.y + v : v;
          poly.push({ x: cur.x, y: cur.y });
        }
        refl = null;
        break;
      case 'C': {
        for (let i = 0; i + 5 < args.length; i += 6) {
          const x1 = at(i, cur.x), y1 = at(i + 1, cur.y), x2 = at(i + 2, cur.x), y2 = at(i + 3, cur.y), x = at(i + 4, cur.x), y = at(i + 5, cur.y);
          cubic(poly, cur.x, cur.y, x1, y1, x2, y2, x, y, stepsFor([cur.x, cur.y], [x1, y1], [x2, y2], [x, y]));
          cur.px = x2;
          cur.py = y2;
          cur.x = x;
          cur.y = y;
          refl = 'cubic';
        }
        break;
      }
      case 'S': {
        for (let i = 0; i + 3 < args.length; i += 4) {
          // S reflects the previous curve's second control — but only when that
          // command was C/c/S/s; otherwise its first control is the current point.
          const x1 = refl === 'cubic' ? cur.x + (cur.x - cur.px) : cur.x, y1 = refl === 'cubic' ? cur.y + (cur.y - cur.py) : cur.y;
          const x2 = at(i, cur.x), y2 = at(i + 1, cur.y), x = at(i + 2, cur.x), y = at(i + 3, cur.y);
          cubic(poly, cur.x, cur.y, x1, y1, x2, y2, x, y, stepsFor([cur.x, cur.y], [x1, y1], [x2, y2], [x, y]));
          cur.px = x2;
          cur.py = y2;
          cur.x = x;
          cur.y = y;
          refl = 'cubic';
        }
        break;
      }
      case 'Q': {
        for (let i = 0; i + 3 < args.length; i += 4) {
          const qx = at(i, cur.x), qy = at(i + 1, cur.y), x = at(i + 2, cur.x), y = at(i + 3, cur.y);
          cubic(poly, cur.x, cur.y, lerp(cur.x, qx, 2 / 3), lerp(cur.y, qy, 2 / 3), lerp(x, qx, 2 / 3), lerp(y, qy, 2 / 3), x, y, stepsFor([cur.x, cur.y], [qx, qy], [x, y]));
          cur.px = qx;
          cur.py = qy;
          cur.x = x;
          cur.y = y;
          refl = 'quad';
        }
        break;
      }
      case 'T': {
        for (let i = 0; i + 1 < args.length; i += 2) {
          // T reflects the previous curve's control — only when that command was
          // Q/q/T/t; otherwise its control is the current point.
          const qx = refl === 'quad' ? cur.x + (cur.x - cur.px) : cur.x, qy = refl === 'quad' ? cur.y + (cur.y - cur.py) : cur.y;
          const x = at(i, cur.x), y = at(i + 1, cur.y);
          cubic(poly, cur.x, cur.y, lerp(cur.x, qx, 2 / 3), lerp(cur.y, qy, 2 / 3), lerp(x, qx, 2 / 3), lerp(y, qy, 2 / 3), x, y, stepsFor([cur.x, cur.y], [qx, qy], [x, y]));
          cur.px = qx;
          cur.py = qy;
          cur.x = x;
          cur.y = y;
          refl = 'quad';
        }
        break;
      }
      case 'A': {
        for (let i = 0; i + 6 < args.length; i += 7) {
          const x = at(i + 5, cur.x), y = at(i + 6, cur.y);
          arc(poly, cur.x, cur.y, args[i]!, args[i + 1]!, args[i + 2]!, args[i + 3]!, args[i + 4]!, x, y);
          cur.x = x;
          cur.y = y;
        }
        refl = null;
        break;
      }
      case 'Z': {
        cur.x = cur.sx;
        cur.y = cur.sy;
        refl = null;
        commit();
        break;
      }
      default:
        throw new Error(`flattenPath: unknown command "${cmd}"`);
    }
  }
  commit();
  return out.map(paper => paper.map(p => [p.x, p.y] as Point));
}
