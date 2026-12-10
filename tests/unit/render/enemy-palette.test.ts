// U10's data-level colour gate: the enemy side reads as dark silhouettes plus
// magenta warnings and stays hue-separated from the player skill spectrum, so
// red/orange/gold/blue/cyan/green stay free for the player. The thresholds live
// here on purpose — they are the agreed separation, not a tuning knob.
import { describe, expect, it } from 'vitest';
import { CARD, PAPER } from '../../../src/core';
import { DEBUFF_KINDS, ENEMY, SCHOOL_COLORS, SCHOOLS } from '../../../src/content';

/** The agreed hue distance between enemy warnings and any player skill colour (degrees). */
const HUE_SEPARATION = 35;
/** A dark silhouette must stay under this HSV value (or sit in the indigo band). */
const BRIGHTNESS_MAX = 0.55;
/** The magenta warning band: high-risk enemy papers live here. */
const MAGENTA_BAND: readonly [number, number] = [295, 345];
/** The indigo band a dark silhouette may lean toward. */
const INDIGO_BAND: readonly [number, number] = [215, 265];
/** Below this RGB channel distance a school paint hides on its backing ("同色隐身"). */
const RGB_DISTANCE = 120;
/** Or it must stand this far apart in relative luminance. */
const LUMINANCE_MIN = 0.12;

function hsv(hex: string): { h: number; s: number; v: number } {
  const value = parseInt(hex.slice(1), 16);
  const r = ((value >> 16) & 255) / 255, g = ((value >> 8) & 255) / 255, b = (value & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const h = d === 0 ? 0
    : max === r ? 60 * (((g - b) / d) % 6 + 6) % 360
    : max === g ? 60 * ((b - r) / d + 2)
    : 60 * ((r - g) / d + 4);
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
}

const channels = (hex: string): [number, number, number] => {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};

/** The plain RGB channel distance between two paints. */
function channelDistance(a: string, b: string): number {
  const [ar, ag, ab] = channels(a), [br, bg, bb] = channels(b);
  return Math.abs(ar - br) + Math.abs(ag - bg) + Math.abs(ab - bb);
}

/** Relative luminance (sRGB) of one paint. */
function luminance(hex: string): number {
  const lin = (v: number): number => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const [r, g, b] = channels(hex).map(lin);
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

const inBand = (h: number, [lo, hi]: readonly [number, number]): boolean => h >= lo && h <= hi;
const darkSilhouette = (hex: string): boolean => {
  const { h, v } = hsv(hex);
  return v <= BRIGHTNESS_MAX || inBand(h, INDIGO_BAND);
};
const magentaWarning = (hex: string): boolean => {
  const { h, s } = hsv(hex);
  return inBand(h, MAGENTA_BAND) && s >= 0.3;
};

/** The player skill spectrum that must stay hue-free (the fire, cold and green papers). */
const PLAYER_SKILL_PAINTS = [SCHOOL_COLORS.melee, SCHOOL_COLORS.barrage, SCHOOL_COLORS.element, SCHOOL_COLORS.precision, SCHOOL_COLORS.summon];

describe('the enemy palette (U10)', () => {
  it('cuts every enemy silhouette from dark paper', () => {
    const bodies = [...ENEMY.crowd, ENEMY.elite_body, ENEMY.elite_core, ENEMY.shot_core, ENEMY.aura, ...ENEMY.boss_layers];
    for (const paint of bodies) expect(darkSilhouette(paint), `${paint} is a dark silhouette`).toBe(true);
    expect(magentaWarning(ENEMY.elite_edge), 'the elite edge is the magenta family, never gold').toBe(true);
  });

  it('paints foe shots and high-risk warnings in the magenta band', () => {
    for (const paint of [ENEMY.shot_body, ENEMY.warning, ENEMY.zone]) {
      expect(magentaWarning(paint), `${paint} is a magenta warning`).toBe(true);
    }
    expect(darkSilhouette(ENEMY.shot_core), 'the shot core is the black-violet family').toBe(true);
  });

  it('keeps every warning hue far from the player skill spectrum', () => {
    for (const warning of [ENEMY.shot_body, ENEMY.warning, ENEMY.zone, ENEMY.elite_edge]) {
      for (const skill of PLAYER_SKILL_PAINTS) {
        expect(hueDistance(hsv(warning).h, hsv(skill).h), `${warning} vs ${skill}`).toBeGreaterThanOrEqual(HUE_SEPARATION);
      }
    }
  });

  it('splits the four debuffs inside the enemy family', () => {
    for (const kind of DEBUFF_KINDS) {
      const paint = ENEMY.debuffs[kind];
      expect(darkSilhouette(paint) || magentaWarning(paint), `${kind} stays in the enemy family`).toBe(true);
    }
  });

  it('keeps the enemy papers and the school bottoms disjoint', () => {
    const schools = new Set(Object.values(SCHOOL_COLORS).map(p => p.toLowerCase()));
    for (const paint of [...ENEMY.crowd, ...ENEMY.boss_layers, ENEMY.shot_body, ENEMY.warning, ENEMY.elite_body, ENEMY.elite_edge]) {
      expect(schools.has(paint.toLowerCase()), `${paint} never doubles as a school bottom`).toBe(false);
    }
    expect(Object.keys(SCHOOL_COLORS).sort()).toEqual([...SCHOOLS].sort());
  });

  it('keeps every school paint readable on card paper and the choice backing (review P1-2)', () => {
    // The hard stop for "同色隐身": a school icon must never match its backing,
    // and must stand apart in channel distance or luminance at every seat.
    expect(Object.keys(SCHOOL_COLORS)).toHaveLength(SCHOOLS.length);
    for (const [school, paint] of Object.entries(SCHOOL_COLORS)) {
      for (const [where, back] of [['card paper', CARD], ['choice backing', PAPER]] as const) {
        expect(paint.toLowerCase(), `${school} is its own paint`).not.toBe(back.toLowerCase());
        const rgb = channelDistance(paint, back);
        const lum = Math.abs(luminance(paint) - luminance(back));
        expect(rgb >= RGB_DISTANCE || lum >= LUMINANCE_MIN, `${school} reads on ${where} (rgb ${rgb}, lum ${lum.toFixed(2)})`).toBe(true);
      }
    }
  });
});
