// M2 Round-2 review P1-A regression: verifies cutHollow's real Pixi Graphics
// context instructions (outer fills + `.cut()` holes) match the SVG nonzero
// winding rule across all 87 card icons and 3 pickup icons (cobweb, human-target,
// orbit, atomic-slashes, time-bomb, standing-potion, etc.).
import { describe, expect, it } from 'vitest';
import { Graphics, Polygon } from 'pixi.js';
import { ROSTER, cardIcon, iconPath, pickupIcon } from '../../../src/content';
import { flattenPath, type Point } from '../../../src/core';
import { cutHollow } from '../../../src/render/fx/cut';

function winding(px: number, py: number, poly: readonly Point[]): number {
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

function nonzeroContains(px: number, py: number, polys: readonly Point[][]): boolean {
  let w = 0;
  for (const poly of polys) w += winding(px, py, poly);
  return w !== 0;
}

function pixiGraphicsContains(px: number, py: number, g: Graphics): boolean {
  for (const instr of g.context.instructions) {
    if (instr.action !== 'fill') continue;
    const sp = instr.data.path.shapePath;
    const holePrims = instr.data.hole?.shapePath.shapePrimitives ?? [];
    for (const prim of sp.shapePrimitives) {
      if (!(prim.shape instanceof Polygon)) continue;
      if (!prim.shape.contains(px, py)) continue;
      const inPrimHole = (prim.holes ?? []).some(h => h.shape instanceof Polygon && h.shape.contains(px, py));
      const inCutHole = holePrims.some(h => h.shape instanceof Polygon && h.shape.contains(px, py));
      if (!inPrimHole && !inCutHole) return true;
    }
  }
  return false;
}

describe('P1-A: Pixi cutHollow matches SVG nonzero rule across all icons', () => {
  const iconNames = [
    ...new Set([
      ...ROSTER.map(c => cardIcon(c.id)),
      pickupIcon('bomb'),
      pickupIcon('heal'),
      pickupIcon('magnet'),
    ]),
  ];

  it('matches nonzero rasterized area for all simple-subpath card and pickup icons (0 filled holes)', () => {
    const GRID = 48;
    const STEP = 512 / GRID;
    // eye-target has a self-crossing subpath whose browser rendering uses Canvas 2D nonzero (pieceHollow);
    // all 89 remaining icons have simple subpaths and must match within 5% even in headless Pixi Graphics.
    const SELF_CROSSING_CANVAS_ONLY = new Set(['eye-target']);
    const failures: string[] = [];
    for (const name of iconNames) {
      if (SELF_CROSSING_CANVAS_ONLY.has(name)) continue;
      const polys = flattenPath(iconPath(name), 8);
      const container = cutHollow(polys, '#000000', 0, 0);
      const face = container.children[1] as Graphics;
      let truth = 0;
      let mismatch = 0;
      for (let gx = 0; gx < GRID; gx++) {
        const px = (gx + 0.5) * STEP;
        for (let gy = 0; gy < GRID; gy++) {
          const py = (gy + 0.5) * STEP;
          const expected = nonzeroContains(px, py, polys);
          const actual = pixiGraphicsContains(px, py, face);
          if (expected) truth++;
          if (expected !== actual) mismatch++;
        }
      }
      const err = truth > 0 ? mismatch / truth : 0;
      if (err > 0.05) failures.push(`${name}: ${(err * 100).toFixed(1)}% mismatch`);
    }
    expect(failures).toEqual([]);
  });
});
