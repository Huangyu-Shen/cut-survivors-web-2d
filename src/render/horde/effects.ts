// Death scraps and damage numbers: made from the battle's events, drawn only.
// Both have a fixed ceiling.
import type { Particle } from 'pixi.js';
import { makePool, makeRng } from '../../core';
import { ELITE, HIT_KILL, HIT_NUMBER, type Horde } from '../../game';
import type { Atlas } from './atlas';
import { sheet, type Sheet } from './particles';

/** The most of each effect on the screen. */
export interface EffectLimits {
  scraps: number;
  numbers: number;
}

const SCRAPS_PER_KILL = 3;
const SCRAP_SECONDS = 0.55;
const NUMBER_SECONDS = 0.8;
/** A hit this close to a number just shown adds to it. */
const MERGE_WITHIN = 44;
const MERGE_SECONDS = 0.3;
const DIGITS = 4;
const DIGIT_WIDTH = 11;

export interface Effects {
  readonly scraps: Sheet;
  readonly numbers: Sheet;
  /** Reads the battle's events, then moves the effects on by dt seconds. */
  update(horde: Horde, dt: number): void;
  /** How many of each are showing. */
  showing(): { scraps: number; numbers: number };
}

export function makeEffects(atlas: Atlas, limits: EffectLimits, scale: number): Effects {
  const rng = makeRng(11);
  const scraps = sheet(limits.scraps, atlas.scraps[0]!, scale, true);
  const bits = makePool(limits.scraps);
  const vx = new Float32Array(limits.scraps), vy = new Float32Array(limits.scraps), spin = new Float32Array(limits.scraps), left = new Float32Array(limits.scraps);

  const numbers = sheet(limits.numbers * DIGITS, atlas.digits[0]![0]!, scale);
  const shown = makePool(limits.numbers);
  const x = new Float32Array(limits.numbers), y = new Float32Array(limits.numbers), value = new Int32Array(limits.numbers), age = new Float32Array(limits.numbers), onElite = new Uint8Array(limits.numbers);

  function scatter(px: number, py: number, kind: number): void {
    for (let n = 0; n < SCRAPS_PER_KILL; n++) {
      const i = bits.take();
      if (i < 0) return;
      const angle = rng() * Math.PI * 2, speed = 40 + rng() * 90;
      const p = scraps.all[i]!;
      p.x = px; p.y = py; p.texture = atlas.scraps[kind === ELITE ? 3 : kind]!;
      vx[i] = Math.cos(angle) * speed; vy[i] = Math.sin(angle) * speed; spin[i] = (rng() - 0.5) * 12; left[i] = SCRAP_SECONDS;
    }
  }

  function count(px: number, py: number, damage: number, elite: boolean): void {
    for (let i = 0; i < shown.end; i++) {
      if (!shown.alive[i] || age[i]! > MERGE_SECONDS || Math.abs(x[i]! - px) > MERGE_WITHIN || Math.abs(y[i]! - py) > MERGE_WITHIN) continue;
      value[i]! += damage; age[i] = 0;
      if (elite) onElite[i] = 1;
      return;
    }
    const i = shown.take();
    if (i < 0) return;
    x[i] = px; y[i] = py; value[i] = damage; age[i] = 0; onElite[i] = elite ? 1 : 0;
  }

  /** Whether the number at (px, py) is a hit on an elite. */
  function nearElite(horde: Horde, px: number, py: number): boolean {
    const e = horde.enemies;
    for (let i = 0; i < e.pool.end; i++) {
      if (e.pool.alive[i] && e.kind[i] === ELITE && Math.abs(e.x[i]! - px) < 1 && Math.abs(e.y[i]! - py) < 1) return true;
    }
    return false;
  }

  function digits(i: number): void {
    const text = Math.min(value[i]!, 10 ** DIGITS - 1);
    const length = text < 10 ? 1 : text < 100 ? 2 : text < 1000 ? 3 : 4;
    let rest = text;
    for (let d = DIGITS - 1; d >= 0; d--) {
      const slot = i * DIGITS + d;
      if (d >= length) { numbers.park(slot); continue; }
      const p: Particle = numbers.all[slot]!;
      p.texture = atlas.digits[onElite[i]!]![rest % 10]!;
      p.x = x[i]! + (d - (length - 1) / 2) * DIGIT_WIDTH;
      p.y = y[i]! - 14 - age[i]! * 28;
      rest = Math.floor(rest / 10);
    }
  }

  return {
    scraps, numbers,
    update(horde, dt) {
      const events = horde.events;
      for (let i = 0; i < events.length; i++) {
        if (events.kind[i] === HIT_KILL) scatter(events.x[i]!, events.y[i]!, events.value[i]!);
        else if (events.kind[i] === HIT_NUMBER) count(events.x[i]!, events.y[i]!, events.value[i]!, nearElite(horde, events.x[i]!, events.y[i]!));
      }
      for (let i = 0; i < bits.end; i++) {
        if (!bits.alive[i]) continue;
        left[i]! -= dt;
        if (left[i]! <= 0) { bits.free(i); scraps.park(i); continue; }
        const p = scraps.all[i]!;
        p.x += vx[i]! * dt; p.y += vy[i]! * dt; p.rotation += spin[i]! * dt; p.alpha = Math.min(1, left[i]! / 0.25);
      }
      for (let i = 0; i < shown.end; i++) {
        if (!shown.alive[i]) continue;
        age[i]! += dt;
        if (age[i]! < NUMBER_SECONDS) { digits(i); continue; }
        shown.free(i);
        for (let d = 0; d < DIGITS; d++) numbers.park(i * DIGITS + d);
      }
    },
    showing: () => ({ scraps: bits.count, numbers: shown.count }),
  };
}
