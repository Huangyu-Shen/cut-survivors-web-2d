import { describe, expect, it } from 'vitest';
import { isInside, makeSwordRing } from '../../../src/game/combat/hazard';

describe('hazard geometry', () => {
  describe('circle', () => {
    const h = { shape: 'circle' as const, cx: 0, cy: 0, radius: 10 };
    it('center is inside', () => expect(isInside(h, 0, 0)).toBe(true));
    it('edge point (10,0) is inside (≤)', () => expect(isInside(h, 10, 0)).toBe(true));
    it('just outside (11,0) is outside', () => expect(isInside(h, 11, 0)).toBe(false));
    it('off-axis corner', () => expect(isInside(h, 5, 8)).toBe(true));
    it('far away', () => expect(isInside(h, 100, 100)).toBe(false));
  });

  describe('ring', () => {
    const h = { shape: 'ring' as const, cx: 0, cy: 0, innerRadius: 5, outerRadius: 10 };
    it('inside hole is outside', () => expect(isInside(h, 0, 0)).toBe(false));
    it('inner edge (5,0) is outside', () => expect(isInside(h, 5, 0)).toBe(false));
    it('middle (7,0) is inside', () => expect(isInside(h, 7, 0)).toBe(true));
    it('outer edge (10,0) is inside', () => expect(isInside(h, 10, 0)).toBe(true));
    it('beyond outer (11,0) is outside', () => expect(isInside(h, 11, 0)).toBe(false));
  });

  describe('line', () => {
    // Horizontal line from (-10,0) to (10,0), half-width 2
    const h = { shape: 'line' as const, x1: -10, y1: 0, x2: 10, y2: 0, halfWidth: 2 };
    it('on segment inside (0,0)', () => expect(isInside(h, 0, 0)).toBe(true));
    it('near start (-9,0)', () => expect(isInside(h, -9, 0)).toBe(true));
    it('near end (9,0)', () => expect(isInside(h, 9, 0)).toBe(true));
    it('off-segment y=1 (within width)', () => expect(isInside(h, 0, 1)).toBe(true));
    it('off-segment y=3 (outside width)', () => expect(isInside(h, 0, 3)).toBe(false));
    it('beyond endpoints but still perpendicular-close (clamped to endpoint)', () => {
      // Point (12,0) → projection clamped to (10,0) → perp dist 0 → inside.
      // This is correct: line segment hazard includes its endpoints and perpendicular strip.
      expect(isInside(h, 12, 0)).toBe(true);
      expect(isInside(h, -12, 0)).toBe(true);
    });
    it('beyond endpoint AND outside width', () => {
      // (12, 5) → clamped to (10,5), perp dist = 5 > 2 → outside
      expect(isInside(h, 12, 5)).toBe(false);
    });
  });

  describe('cone', () => {
    // Cone at (0,0), angle=0 (points +x), halfAngle=30°, radius=10
    const h = { shape: 'cone' as const, cx: 0, cy: 0, angle: 0, halfAngle: Math.PI / 6, radius: 10 };
    it('directly forward (5,0) inside', () => expect(isInside(h, 5, 0)).toBe(true));
    it('inside +15° (well within half-angle)', () => {
      const p = { x: 10 * Math.cos(Math.PI / 12), y: 10 * Math.sin(Math.PI / 12) };
      expect(isInside(h, p.x, p.y)).toBe(true);
    });
    it('just outside +45° (past halfAngle=30°)', () => {
      const p = { x: 10 * Math.cos(Math.PI / 4), y: 10 * Math.sin(Math.PI / 4) };
      expect(isInside(h, p.x, p.y)).toBe(false);
    });
    it('backwards (-5,0) outside', () => expect(isInside(h, -5, 0)).toBe(false));
    it('too far (15,0) outside', () => expect(isInside(h, 15, 0)).toBe(false));
  });

  describe('swordRing — 3 gaps, safe inside gaps', () => {
    // Total gap arc = 0.6*2π = 3.77 rad; per gap = 3.77/3 ≈ 1.257 rad ≈ 72°
    const h = makeSwordRing(0, 0, 60, 80, 3);
    const annulusMiddle = 70; // 60-80 annulus centerline

    it('annulus outside any gap → inside lethal area', () => {
      // Direction π/4 (45°). Gaps are centered at 0, 2π/3, 4π/3 → π/4 is not in a gap.
      const p = { x: annulusMiddle * Math.cos(Math.PI / 4), y: annulusMiddle * Math.sin(Math.PI / 4) };
      expect(isInside(h, p.x, p.y)).toBe(true);
    });

    it('annulus inside a gap → safe (not inside)', () => {
      // Gap at angle 0 has width ~1.257, so safe zone is [-0.628, +0.628]
      // Point at angle 0 (positive x axis)
      const p = { x: annulusMiddle, y: 0 };
      expect(isInside(h, p.x, p.y)).toBe(false);
    });

    it('inside the hole → always outside', () => {
      expect(isInside(h, 0, 0)).toBe(false);
      expect(isInside(h, 40, 0)).toBe(false);
    });

    it('beyond outer radius → always outside', () => {
      expect(isInside(h, 90, 0)).toBe(false);
    });
  });
});
