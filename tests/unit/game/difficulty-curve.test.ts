import { describe, expect, it } from 'vitest';
import { DIFFICULTY } from '../../../src/content';
import { curveAt } from '../../../src/game';

describe('curveAt', () => {
  const pts = [[0, 2], [10, 1], [20, 3]] as const;
  it('is linear between points and flat outside them', () => {
    expect(curveAt(pts, -5)).toBe(2);
    expect(curveAt(pts, 5)).toBeCloseTo(1.5);
    expect(curveAt(pts, 15)).toBeCloseTo(2);
    expect(curveAt(pts, 99)).toBe(3);
  });

  it('is tight at the start of every floor, looser in the middle, tight again before the BOSS', () => {
    for (const points of DIFFICULTY.curve) {
      const open = curveAt(points, 0), early = curveAt(points, 30), mid = curveAt(points, 240), end = points.at(-1)![1];
      expect(open).toBeGreaterThan(early);
      expect(early).toBeGreaterThan(mid);
      expect(end).toBeGreaterThan(mid);
    }
  });
});
