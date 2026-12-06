// A horde battle: 2000 enemies closing on a hero who cannot die, with blasts,
// bullets, experience and warning zones in play. The numbers kept on the field
// come from the caller; how everything behaves comes from the tuning.
import type { HordeTuning } from '../../content';
import { makeEvents, makeGrid, makePool, type Events, type Grid, type Pool } from '../../core';
import { attack } from '../combat/combat';
import { moveEnemies, refill } from '../enemies/enemies';
import { gather } from '../loot/xp';
/** The sample world's old input shape; U4 replaces this world with Run. */
export interface HordeMove { dx: number; dy: number }

/** An event: an enemy died at x, y; value is its kind. */
export const HIT_KILL = 1;
/** An event: a damage number to show at x, y for a critical hit; value is the damage. */
export const HIT_NUMBER = 2;
/** An event: the same for a hit on an elite, the one that kills it included. */
export const HIT_ELITE = 3;

/** Enemy kinds 0 to 3 are the normal shapes; this one is an elite. */
export const ELITE = 4;

/** How much of each thing the battle keeps on the field. */
export interface HordeCounts {
  normals: number;
  elites: number;
  /** The hero's bullets. */
  shots: number;
  foeShots: number;
  /** The most experience pieces on the ground; beyond it they merge. */
  xp: number;
  warnings: number;
}

/** Enemies, one value per pool slot. */
export interface Enemies {
  pool: Pool;
  x: Float32Array;
  y: Float32Array;
  kind: Uint8Array;
  hp: Float32Array;
  speed: Float32Array;
  /** Seconds the hit flash still shows. */
  flash: Float32Array;
}

/** Bullets, one value per pool slot. */
export interface Bullets {
  pool: Pool;
  x: Float32Array;
  y: Float32Array;
  vx: Float32Array;
  vy: Float32Array;
  /** Seconds left. */
  life: Float32Array;
  /** Seconds until the bullet can hit again. */
  rest: Float32Array;
}

/** Experience on the ground, one value per pool slot. */
export interface Pickups {
  pool: Pool;
  x: Float32Array;
  y: Float32Array;
  value: Float64Array;
}

/** Warning zones: where each is and the seconds it has left. */
export interface Warnings {
  x: Float32Array;
  y: Float32Array;
  left: Float32Array;
}

/** The whole battle. */
export interface Horde {
  readonly tuning: HordeTuning;
  readonly counts: HordeCounts;
  readonly rng: () => number;
  /** Seconds of battle. */
  t: number;
  hero: { x: number; y: number };
  enemies: Enemies;
  shots: Bullets;
  foeShots: Bullets;
  xp: Pickups;
  warnings: Warnings;
  /** Since the last clear; whoever draws reads and clears it. */
  events: Events;
  kills: number;
  xpDropped: number;
  xpCollected: number;
  isElite(slot: number): boolean;
  /** Rebuilt inside a step. */
  grid: Grid;
  near: Int32Array;
  areaClock: number;
}

/** The parts of a step, in the order they run. */
export type HordePart = 'move' | 'attack' | 'loot';

const CELL = 32;
const EVENT_ROOM = 4096;

function bullets(n: number): Bullets {
  return { pool: makePool(n), x: new Float32Array(n), y: new Float32Array(n), vx: new Float32Array(n), vy: new Float32Array(n), life: new Float32Array(n), rest: new Float32Array(n) };
}

/**
 * Sets up a battle with the field already full.
 *
 * @example
 * const horde = createHorde(readHordeTuning(), counts, makeRng(1));
 * stepHorde(horde, { dx: 1, dy: 0 }, STEP);
 */
export function createHorde(tuning: HordeTuning, counts: HordeCounts, rng: () => number): Horde {
  const size = counts.normals + counts.elites;
  const { width, height } = tuning.field;
  const enemies: Enemies = { pool: makePool(size), x: new Float32Array(size), y: new Float32Array(size), kind: new Uint8Array(size), hp: new Float32Array(size), speed: new Float32Array(size), flash: new Float32Array(size) };
  const horde: Horde = {
    tuning, counts, rng,
    t: 0,
    hero: { x: width / 2, y: height / 2 },
    enemies,
    shots: bullets(counts.shots),
    foeShots: bullets(counts.foeShots),
    xp: { pool: makePool(counts.xp), x: new Float32Array(counts.xp), y: new Float32Array(counts.xp), value: new Float64Array(counts.xp) },
    warnings: { x: new Float32Array(counts.warnings), y: new Float32Array(counts.warnings), left: new Float32Array(counts.warnings) },
    events: makeEvents(EVENT_ROOM),
    kills: 0, xpDropped: 0, xpCollected: 0,
    isElite: slot => enemies.kind[slot] === ELITE,
    grid: makeGrid(width, height, CELL, size),
    near: new Int32Array(size),
    areaClock: 0,
  };
  refill(horde);
  return horde;
}

/**
 * One step of battle. mark, when given, is called as each part ends, so the
 * caller can time them with its own clock.
 */
export function stepHorde(horde: Horde, move: HordeMove, dt: number, mark?: (part: HordePart) => void): void {
  const { hero, tuning } = horde;
  horde.t += dt;
  hero.x = Math.max(0, Math.min(tuning.field.width, hero.x + move.dx * tuning.hero.speed * dt));
  hero.y = Math.max(0, Math.min(tuning.field.height, hero.y + move.dy * tuning.hero.speed * dt));
  moveEnemies(horde, dt);
  mark?.('move');
  attack(horde, dt);
  mark?.('attack');
  gather(horde);
  refill(horde);
  mark?.('loot');
}
