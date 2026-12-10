// Area F M3 review P1-1/P1-3 regressions: a fan attack without an arc draws the
// whole circle it really hits (never a default wedge pointing right), and a fan
// ground zone draws the real sector of its arc instead of a full disc.
import { describe, expect, it } from 'vitest';
import { FULL_TURN, footprintSpread, isFullTurn, sectorPoints, zoneShape } from '../../../src/render/fx/fan';

describe('fan footprint', () => {
  it('falls back to the whole circle when the arc is missing or degenerate', () => {
    expect(footprintSpread(undefined)).toBe(FULL_TURN);
    expect(footprintSpread(Number.NaN)).toBe(FULL_TURN);
    expect(footprintSpread(0)).toBe(FULL_TURN);
    expect(footprintSpread(FULL_TURN)).toBe(FULL_TURN);
    expect(footprintSpread(FULL_TURN + 0.5)).toBe(FULL_TURN);
    expect(isFullTurn(footprintSpread(undefined))).toBe(true);
  });

  it('keeps a real arc as a right-sized sector', () => {
    expect(footprintSpread(0.8)).toBe(0.8);
    expect(isFullTurn(0.8)).toBe(false);
    const points = sectorPoints(100, 0, 0.8, 18);
    expect(points[0]).toEqual([0, 0]);
    for (const [x, y] of points.slice(1)) {
      expect(Math.hypot(x, y)).toBeCloseTo(100, 6);
      expect(Math.abs(Math.atan2(y, x))).toBeLessThanOrEqual(0.4 + 1e-9);
    }
  });

  it('draws a fan shot with no arc across every side of the circle', () => {
    const spread = footprintSpread(undefined);
    const ring = sectorPoints(100, 0, spread, 24);
    // A missing arc must not default to a 60° wedge facing right: the outline
    // reaches the left, top and bottom of the circle as well.
    const xs = ring.map(([x]) => x), ys = ring.map(([, y]) => y);
    expect(Math.min(...xs)).toBeLessThan(-90);
    expect(Math.max(...xs)).toBeGreaterThan(90);
    expect(Math.min(...ys)).toBeLessThan(-90);
    expect(Math.max(...ys)).toBeGreaterThan(90);
  });
});

describe('zoneShape', () => {
  it('gives a fan zone the real sector of its arc and aim', () => {
    const shape = zoneShape({ radius: 140, arc: 0.8, aimX: 0, aimY: 1 }, 18);
    expect(shape[0]).toEqual([0, 0]);
    const arc = shape.slice(1);
    for (const [x, y] of arc) {
      expect(Math.hypot(x, y)).toBeCloseTo(140, 6);
      expect(Math.abs(Math.atan2(y, x) - Math.PI / 2)).toBeLessThanOrEqual(0.4 + 1e-9);
    }
    // Nothing behind the aim: the sector never reaches the lower half.
    expect(arc.every(([, y]) => y > 0)).toBe(true);
  });

  it('keeps a zone with no arc a whole circle', () => {
    const shape = zoneShape({ radius: 140 }, 18);
    expect(shape).toHaveLength(18);
    // No centre vertex: the outline is a ring, so it closes as a disc.
    expect(shape.some(([x, y]) => x === 0 && y === 0)).toBe(false);
    const xs = shape.map(([x]) => x), ys = shape.map(([, y]) => y);
    expect(Math.min(...xs)).toBeLessThan(0);
    expect(Math.max(...xs)).toBeGreaterThan(0);
    expect(Math.min(...ys)).toBeLessThan(0);
    expect(Math.max(...ys)).toBeGreaterThan(0);
  });
});
