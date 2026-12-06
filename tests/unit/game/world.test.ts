import { describe, expect, it } from 'vitest';
import { CHARACTERS, LAYERS } from '../../../src/content';
import { STEP } from '../../../src/core';
import { createRun, stepRun } from '../../../src/game';

/** The first stance, moved through the same fixed-step entry as the app. */
function run() {
  return createRun({ character: CHARACTERS[0]!, layers: LAYERS, seed: 1 });
}

describe('stepRun world movement', () => {
  it('moves the hero by its authored speed in one second', () => {
    const state = run(), x0 = state.player.x;
    for (let i = 0; i < 60; i++) stepRun(state, { x: 1, y: 0 }, STEP);
    expect(state.player.x - x0).toBeCloseTo(state.player.speed, 6);
    expect(state.t).toBeCloseTo(1, 6);
  });

  it('has no field boundary: diagonal travel continues past the old rectangle', () => {
    const state = run();
    for (let i = 0; i < 600; i++) stepRun(state, { x: -1, y: 1 }, STEP);
    const distance = 10 * state.player.speed / Math.SQRT2;
    expect(state.player.x).toBeCloseTo(-distance, 6);
    expect(state.player.y).toBeCloseTo(distance, 6);
    expect(Number.isFinite(state.player.x)).toBe(true);
    expect(Number.isFinite(state.player.y)).toBe(true);
  });
});
