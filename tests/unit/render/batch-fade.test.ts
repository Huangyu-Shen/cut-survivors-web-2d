// Area D plan U2/KTD2 + U10: the crowd's faded paper is computed from palette
// colours and always lands between the enemy colour and the table paper —
// including the dark enemy-family silhouettes (plan U10's layered fading).
import { describe, expect, it } from 'vitest';
import { CHARCOAL, DEEP_INDIGO, INK_VIOLET, MAGENTA, ORANGE, PAPER, PLUM, RED, WINE } from '../../../src/core';
import { fadePaper } from '../../../src/render/batch/fade';

const channels = (color: string): number[] => {
  const value = parseInt(color.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};
const distance = (a: number[], b: number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);

describe('fadePaper', () => {
  it.each([RED, ORANGE, WINE, INK_VIOLET, DEEP_INDIGO, CHARCOAL, PLUM, MAGENTA])('mixes %s closer to the table paper', color => {
    const faded = fadePaper(color, 0.28);
    expect(distance(channels(faded), channels(PAPER))).toBeLessThan(distance(channels(color), channels(PAPER)));
  });

  it('keeps every channel inside 0–255', () => {
    for (const color of [RED, ORANGE, WINE, PAPER, INK_VIOLET, DEEP_INDIGO, CHARCOAL, PLUM, MAGENTA]) {
      for (const share of [0, 0.2, 0.4, 1]) {
        for (const channel of channels(fadePaper(color, share))) {
          expect(channel).toBeGreaterThanOrEqual(0);
          expect(channel).toBeLessThanOrEqual(255);
        }
      }
    }
  });

  it('returns the colour itself at share 0 and the paper at share 1', () => {
    expect(fadePaper(RED, 0)).toBe(RED.toLowerCase());
    expect(fadePaper(RED, 1)).toBe(PAPER.toLowerCase());
  });

  it('moves monotonically toward the paper as the share grows', () => {
    let last = distance(channels(fadePaper(RED, 0)), channels(PAPER));
    for (const share of [0.1, 0.2, 0.3, 0.4]) {
      const now = distance(channels(fadePaper(RED, share)), channels(PAPER));
      expect(now).toBeLessThanOrEqual(last);
      last = now;
    }
  });

  it('always returns a six-digit hex colour', () => {
    expect(fadePaper(WINE, 0.33)).toMatch(/^#[0-9a-f]{6}$/);
  });
});
