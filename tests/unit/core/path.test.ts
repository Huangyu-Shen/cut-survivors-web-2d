// Review round 1 (P1-1): flattenPath follows the SVG curve-continuation rules
// exactly — S/T only reflect the previous curve's control point after C/c/S/s
// (resp. Q/q/T/t); after anything else the first control point is the current
// point. Compound paths keep every subpath, and a nonzero fill (what the canvas
// fill('nonzero') and the Pixi hole check draw) leaves nested holes open.
import { describe, expect, it } from 'vitest';
import { flattenPath, type Point } from '../../../src/core';
import { readFileSync } from 'node:fs';

/** The pinned icon package, read directly: these checks need particular icons whether or not a card still uses them. */
const SOURCE = JSON.parse(readFileSync('node_modules/@iconify-json/game-icons/icons.json', 'utf8')) as { icons: Record<string, { body: string }> };

/** The single path data of one icon of the package. */
function iconPath(name: string): string {
  const body = SOURCE.icons[name]?.body;
  if (!body) throw new Error(`the icon package has no "${name}"`);
  return /<path\b[^>]*\sd="([^"]+)"/.exec(body)![1]!;
}

/** Signed winding of one closed polyline around (x, y) — the nonzero fill rule. */
function windingOf(poly: readonly Point[], x: number, y: number): number {
  let w = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i]!;
    const [x2, y2] = poly[(i + 1) % poly.length]!;
    if (y1 <= y) {
      if (y2 > y && (x2 - x1) * (y - y1) - (x - x1) * (y2 - y1) > 0) w += 1;
    } else if (y2 <= y && (x2 - x1) * (y - y1) - (x - x1) * (y2 - y1) < 0) w -= 1;
  }
  return w;
}

/** The winding number of the whole compound path: 0 means the hole stays open. */
const compoundAt = (polys: readonly Point[][], x: number, y: number): number =>
  polys.reduce((total, poly) => total + windingOf(poly, x, y), 0);

/** Grid-samples the bbox of subpath i and returns the points inside that subpath. */
function samplesInside(polys: readonly Point[][], i: number): [number, number][] {
  const poly = polys[i]!;
  const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const out: [number, number][] = [];
  for (let x = minX; x <= maxX; x += (maxX - minX) / 24 + 0.5) {
    for (let y = minY; y <= maxY; y += (maxY - minY) / 24 + 0.5) {
      if (windingOf(poly, x, y) !== 0) out.push([x, y]);
    }
  }
  return out;
}

function bounds(polys: readonly Point[][]): { minX: number; minY: number; maxX: number; maxY: number } {
  const flat = polys.flat();
  return {
    minX: Math.min(...flat.map(p => p[0])), maxX: Math.max(...flat.map(p => p[0])),
    minY: Math.min(...flat.map(p => p[1])), maxY: Math.max(...flat.map(p => p[1])),
  };
}

describe('flattenPath (review P1-1)', () => {
  it('takes the current point as S\'s first control after a non-curve command', () => {
    // S after L must flatten exactly like the cubic with control point (20, 10).
    expect(flattenPath('M 10 10 L 20 10 S 30 10 30 20'))
      .toEqual(flattenPath('M 10 10 L 20 10 C 20 10 30 10 30 20'));
    // A move resets the reflection too.
    expect(flattenPath('M 0 0 C 0 10 10 10 10 0 M 10 0 S 20 0 20 10'))
      .toEqual(flattenPath('M 0 0 C 0 10 10 10 10 0 M 10 0 C 10 0 20 0 20 10'));
    // A real S chain still reflects the previous second control.
    expect(flattenPath('M 0 0 C 0 10 10 10 10 0 S 20 0 20 10'))
      .toEqual(flattenPath('M 0 0 C 0 10 10 10 10 0 C 10 -10 20 0 20 10'));
  });

  it('takes the current point as T\'s control after a non-curve command', () => {
    expect(flattenPath('M 10 10 L 20 10 T 30 20'))
      .toEqual(flattenPath('M 10 10 L 20 10 Q 20 10 30 20'));
    // A real T chain still reflects the previous quad control.
    expect(flattenPath('M 0 0 Q 5 10 10 0 T 20 0'))
      .toEqual(flattenPath('M 0 0 Q 5 10 10 0 Q 15 -10 20 0'));
  });

  it('cuts the nine S/T-affected icons back inside their viewBox', () => {
    for (const name of ['angel-wings', 'armchair', 'boar', 'broken-shield', 'carnivorous-plant', 'charging-bull', 'fangs', 'magnet', 'magnet-blast']) {
      const { minX, minY, maxX, maxY } = bounds(flattenPath(iconPath(name)));
      expect(minX, `${name} left edge`).toBeGreaterThanOrEqual(0);
      expect(minY, `${name} top edge`).toBeGreaterThanOrEqual(0);
      expect(maxX, `${name} right edge`).toBeLessThanOrEqual(512);
      expect(maxY, `${name} bottom edge`).toBeLessThanOrEqual(512);
    }
    // The review's spot-check: carnivorous-plant's left edge is back at ~92.
    expect(bounds(flattenPath(iconPath('carnivorous-plant'))).minX).toBeCloseTo(92, -1);
  });

  it('keeps every subpath of a compound icon', () => {
    for (const name of ['time-bomb', 'standing-potion', 'cobweb', 'orbit', 'human-target']) {
      const polys = flattenPath(iconPath(name));
      expect(polys.length, `${name} subpaths`).toBeGreaterThanOrEqual(2);
      for (const poly of polys) expect(poly.length, `${name} subpath corners`).toBeGreaterThanOrEqual(3);
    }
    expect(flattenPath(iconPath('cobweb')).length, 'the web\'s strands and cells').toBeGreaterThanOrEqual(8);
    expect(flattenPath(iconPath('time-bomb')).length, 'the bomb body plus its spark and holes').toBeGreaterThanOrEqual(10);
  });

  it('leaves the nested holes open under the nonzero raster fill', () => {
    // What canvas fill('nonzero') and the Pixi hole check draw is the winding
    // number test below. These icon paths nest holes one level deep with a
    // reversed winding, so every even-depth region (the body) is filled and
    // every odd-depth region (a hole inside the body) stays open.
    for (const name of ['time-bomb', 'human-target', 'cobweb', 'orbit', 'standing-potion']) {
      const polys = flattenPath(iconPath(name));
      let holes = 0, solid = 0;
      for (let i = 0; i < polys.length; i++) {
        for (const [x, y] of samplesInside(polys, i)) {
          const depth = polys.reduce((n, poly) => n + (windingOf(poly, x, y) !== 0 ? 1 : 0), 0);
          const total = compoundAt(polys, x, y);
          if (depth % 2 === 0) {
            holes += 1;
            expect(total, `${name} hole at ${x.toFixed(0)},${y.toFixed(0)}`).toBe(0);
          } else {
            solid += 1;
            expect(total, `${name} body at ${x.toFixed(0)},${y.toFixed(0)}`).not.toBe(0);
          }
        }
      }
      expect(holes, `${name} has sampled hole area`).toBeGreaterThan(0);
      expect(solid, `${name} has sampled filled area`).toBeGreaterThan(0);
    }
  });
});
