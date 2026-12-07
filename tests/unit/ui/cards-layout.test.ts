import { describe, expect, it } from 'vitest';
import { cardLayout, digitIndex } from '../../../src/ui/screens/cards-layout';

const STAGE_W = 1600, MARGIN = 48;

describe('cardLayout', () => {
  it('keeps the three-card layout pixel-identical to the original screen', () => {
    const l = cardLayout(3);
    expect(l.x).toEqual([120, 605, 1090]);
    expect(l.scale).toBe(1);
    expect(l.y).toBe(240);
    expect(l.cardW).toBe(390);
    expect(l.cardH).toBe(560);
  });

  it('matches the layout table for 4 / 5 / 6 cards', () => {
    const table = [
      { count: 4, scale: 0.918, cardW: 358.0, x: [48, 430, 812, 1194] },
      { count: 5, scale: 0.722, cardW: 281.6, x: [48, 353.6, 659.2, 964.8, 1270.4] },
      { count: 6, scale: 0.591, cardW: 230.7, x: [48, 302.7, 557.3, 812, 1066.7, 1321.3] },
    ];
    for (const row of table) {
      const l = cardLayout(row.count);
      expect(l.scale).toBeCloseTo(row.scale, 2);
      expect(l.cardW).toBeCloseTo(row.cardW, 0);
      row.x.forEach((x, i) => expect(l.x[i]!).toBeCloseTo(x, 0));
    }
  });

  it('centres every count with equal margins, constant gaps and no overflow', () => {
    for (let count = 3; count <= 6; count++) {
      const l = cardLayout(count);
      const gap = count <= 3 ? 95 : 24;
      expect(l.x[0]!).toBeCloseTo(STAGE_W - (l.x[count - 1]! + l.cardW), 5);
      for (let i = 1; i < count; i++) expect(l.x[i]! - l.x[i - 1]! - l.cardW).toBeCloseTo(gap, 5);
      for (const x of l.x) expect(x + l.cardW).toBeLessThanOrEqual(STAGE_W - MARGIN + 0.001);
      expect(l.y + l.cardH).toBeLessThanOrEqual(828);
      expect(l.y).toBeGreaterThanOrEqual(190);
    }
  });

  it('centres one and two cards too', () => {
    for (const count of [1, 2]) {
      const l = cardLayout(count);
      expect(l.x[0]!).toBeCloseTo(STAGE_W - (l.x[count - 1]! + l.cardW), 5);
    }
  });
});

describe('digitIndex', () => {
  it('maps Digit1–Digit6 to zero-based slots', () => {
    expect([1, 2, 3, 4, 5, 6].map(n => digitIndex(`Digit${n}`))).toEqual([0, 1, 2, 3, 4, 5]);
  });
  it('ignores keys outside the choice range', () => {
    for (const code of ['Digit0', 'Digit7', 'KeyX', 'KeyR', 'Escape', 'Numpad1']) {
      expect(digitIndex(code)).toBeNull();
    }
  });
});