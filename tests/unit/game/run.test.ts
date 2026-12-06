import { describe, expect, it } from 'vitest';
import { CHARACTERS, LAYERS, type Character } from '../../../src/content';
import { STEP } from '../../../src/core';
import {
  createRun, movePlayer, stepRun,
  type InputState, type Run,
} from '../../../src/game';

/** The two starting stances, looked up by their stable ids. */
function stance(id: 'precision' | 'barrage'): Character {
  const character = CHARACTERS.find(c => c.id === `sword-${id}`);
  if (!character) throw new Error(`missing test character ${id}`);
  return character;
}

/** A run with the content every later unit extends. */
function start(id: 'precision' | 'barrage' = 'precision'): Run {
  return createRun({ character: stance(id), layers: LAYERS, seed: 7 });
}

/** Advances the simulation without a browser or an app. */
function advance(run: Run, seconds: number, input: InputState = { x: 0, y: 0 }): void {
  for (let i = 0; i < Math.round(seconds / STEP); i++) stepRun(run, input, STEP);
}

describe('createRun', () => {
  it.each([
    ['precision', 100, 200, 'w_homing'],
    ['barrage', 90, 205, 'w_volley'],
  ] as const)('starts %s with its authored health, speed and weapon', (id, hp, speed, weapon) => {
    const run = start(id);
    expect(run.phase).toBe('field');
    expect(run.t).toBe(0);
    expect(run.player).toMatchObject({ hp, maxHp: hp, speed, armor: 0 });
    expect(run.cards.owned).toEqual([]);
    expect(run.startingWeapon).toBe(weapon);
    expect(run.rng()).toBe(start(id).rng());
  });

  it('places the hero at the origin of an unbounded field', () => {
    const run = start();
    expect(run.player.x).toBe(0);
    expect(run.player.y).toBe(0);
    expect(LAYERS[0]).toMatchObject({ index: 1, id: 'outer-rift' });
  });
});

describe('movePlayer', () => {
  it('normalizes diagonal movement and does not leave an unbounded map', () => {
    const run = start();
    movePlayer(run.player, { x: 1, y: 1 }, STEP);
    expect(Math.hypot(run.player.vx, run.player.vy)).toBeCloseTo(200, 10);
    expect(run.player.x).toBeCloseTo(200 * STEP / Math.SQRT2, 10);
    expect(Number.isFinite(run.player.x)).toBe(true);
    movePlayer(run.player, { x: 0, y: 0 }, STEP);
    expect(run.player.vx).toBe(0);
    expect(run.player.vy).toBe(0);
  });
});

describe('stepRun', () => {
  it('repeats positions exactly for the same seed, stance, inputs and steps', () => {
    const a = start(), b = start();
    const input = { x: 1, y: 0 };
    advance(a, 2, input);
    advance(b, 1, input);
    advance(b, 1, input);
    expect(a.player.x).toBe(b.player.x);
    expect(a.player.y).toBe(b.player.y);
    expect(a.t).toBe(b.t);
  });

  it('advances the play clock only while the run is active', () => {
    const run = start();
    advance(run, 1);
    run.clock.paused = true;
    advance(run, 1);
    expect(run.t).toBeCloseTo(1, 10);
    expect(run.clock.elapsed).toBeCloseTo(1, 10);
    run.clock.paused = false;
    advance(run, 1);
    expect(run.t).toBeCloseTo(2, 10);
    expect(run.clock.elapsed).toBeCloseTo(2, 10);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, -1, 0])('ignores invalid dt %s without corrupting state', dt => {
    const run = start();
    run.player.safeFor = 0.6;
    stepRun(run, { x: 1, y: 0 }, dt);
    expect(run.player.x).toBe(0);
    expect(run.player.y).toBe(0);
    expect(run.player.safeFor).toBe(0.6);
    expect(run.clock.elapsed).toBe(0);
    expect(run.t).toBe(0);
  });

  it('ends the run once and stops advancing afterwards', () => {
    const run = start();
    advance(run, 1);
    run.phase = 'settlement';
    const x = run.player.x;
    advance(run, 10, { x: 1, y: 0 });
    expect(run.t).toBeCloseTo(1, 10);
    expect(run.player.x).toBe(x);
  });
});
