// Mixing an enemy's paper colour down toward the table paper, so the horde
// recedes behind the hero, elites and warnings (Area D plan KTD2). The result is
// computed from palette constants only: no new colour is written by hand.
import { PAPER } from '../../core';

function channel(color: string): [number, number, number] {
  const to = parseInt(color.slice(1), 16);
  return [(to >> 16) & 255, (to >> 8) & 255, to & 255];
}

/** A '#rrggbb' colour with every channel kept inside 0–255. */
function hex(rgb: readonly [number, number, number]): string {
  return `#${rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * `color` mixed toward PAPER by `share`: 0 keeps the colour, 1 makes it the table paper.
 * Channels never leave 0–255, so the fade can never invent a colour outside the palette.
 *
 * @example
 * fadePaper(RED, 0.32); // a dustier red, closer to PAPER
 */
export function fadePaper(color: string, share: number): string {
  const k = Math.max(0, Math.min(1, share));
  const from = channel(color), to = channel(PAPER);
  const mix = (a: number, b: number): number => Math.round(a + (b - a) * k);
  return hex([mix(from[0], to[0]), mix(from[1], to[1]), mix(from[2], to[2])]);
}
