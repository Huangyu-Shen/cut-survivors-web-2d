// Area D plan U2/KTD3: a direction becomes one of a fixed number of baked
// facings, always inside the ring.
import { describe, expect, it } from 'vitest';
import { facingIndex } from '../../../src/render/batch/facing';

describe('facingIndex', () => {
  it('puts the four axes at their slots', () => {
    expect(facingIndex(1, 0, 16)).toBe(0);
    expect(facingIndex(0, 1, 16)).toBe(4);
    expect(facingIndex(-1, 0, 16)).toBe(8);
    expect(facingIndex(0, -1, 16)).toBe(12);
  });

  it('rounds a diagonal to the nearest slot', () => {
    expect(facingIndex(1, 1, 16)).toBe(2);
    expect(facingIndex(-1, 1, 16)).toBe(6);
    expect(facingIndex(-1, -1, 16)).toBe(10);
    expect(facingIndex(1, -1, 16)).toBe(14);
  });

  it('treats a zero direction as facing 0', () => {
    expect(facingIndex(0, 0, 16)).toBe(0);
  });

  it('wraps negative angles instead of going below zero', () => {
    for (let i = 0; i < 64; i++) {
      const a = -Math.PI + (i / 64) * Math.PI * 2;
      const slot = facingIndex(Math.cos(a), Math.sin(a), 16);
      expect(slot).toBeGreaterThanOrEqual(0);
      expect(slot).toBeLessThan(16);
    }
  });

  it('works for any facing count', () => {
    expect(facingIndex(0, 1, 4)).toBe(1);
    expect(facingIndex(-1, 0, 8)).toBe(4);
    expect(facingIndex(1, 0, 1)).toBe(0);
  });
});
