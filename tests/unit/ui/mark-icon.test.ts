// Regression guard: markIconPath must centre every card icon inside its
// [0, half*2] paper square (never shifted into the bottom-right quadrant).
import { describe, expect, it } from 'vitest';
import { ROSTER, cardIcon } from '../../../src/content';
import { markIconPath, scissorsCursor } from '../../../src/ui/paper';
import { CUT_ANGLE } from '../../../src/ui/screens/cards';

function pathBounds(d: string): { minX: number; minY: number; maxX: number; maxY: number } {
  const nums = d.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i + 1 < nums.length; i += 2) {
    const x = nums[i]!, y = nums[i + 1]!;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

describe('markIconPath centering', () => {
  it('places all 87 card icons centred inside [0, half*2] without bottom-right clipping', () => {
    const half = 64;
    const span = half * 2;
    const failures: string[] = [];
    for (const card of ROSTER) {
      const icon = cardIcon(card.id);
      const b = pathBounds(markIconPath(icon, half));
      const cx = (b.minX + b.maxX) / 2;
      const cy = (b.minY + b.maxY) / 2;
      // Allow slight rough-edge / source viewBox overhang (±4px), but center must stay near half (not shifted +half).
      if (b.minX < -4 || b.minY < -4 || b.maxX > span + 4 || b.maxY > span + 4) {
        failures.push(`${card.id} (${icon}): out of bounds [${b.minX.toFixed(1)}, ${b.minY.toFixed(1)}, ${b.maxX.toFixed(1)}, ${b.maxY.toFixed(1)}]`);
      }
      if (Math.abs(cx - half) > 24 || Math.abs(cy - half) > 24) {
        failures.push(`${card.id} (${icon}): off-centre (${cx.toFixed(1)}, ${cy.toFixed(1)}) vs ${half}`);
      }
    }
    expect(failures).toEqual([]);
  });
});

describe('scissors orientation & cut stroke direction', () => {
  it('rotates the scissors cursor 180° (bottom-right handles to top-left tips) with top-left hotspot', () => {
    const css = scissorsCursor();
    expect(decodeURIComponent(css)).toContain('rotate(180 256 256)');
    expect(css.endsWith(') 4 4')).toBe(true);
  });

  it('cuts from top-right to bottom-left (cos < 0, sin > 0)', () => {
    expect(Math.cos(CUT_ANGLE)).toBeLessThan(0);
    expect(Math.sin(CUT_ANGLE)).toBeGreaterThan(0);
  });
});
