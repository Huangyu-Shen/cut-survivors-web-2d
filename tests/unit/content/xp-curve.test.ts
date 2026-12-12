// The experience curve keeps growing past its last authored level: no division by zero,
// no flat step, no negative or infinite cost, so a long run never stops levelling by accident.
import { describe, expect, it } from 'vitest';
import { MAX_LEVEL_CAP, XP_CURVE, xpForLevel } from '../../../src/content';

describe('the experience curve', () => {
  it('rises at every level, authored or extrapolated, and stays finite', () => {
    const last = XP_CURVE[XP_CURVE.length - 1]![0];
    for (let level = 2; level <= Math.max(last, MAX_LEVEL_CAP) + 20; level++) {
      const cost = xpForLevel(level);
      expect(Number.isFinite(cost), `level ${level}`).toBe(true);
      expect(cost, `level ${level}`).toBeGreaterThan(xpForLevel(level - 1));
    }
  });
});
