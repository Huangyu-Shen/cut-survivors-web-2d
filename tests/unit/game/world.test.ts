import { describe, expect, it } from 'vitest';
import { TUNING } from '../../../src/content';
import { STEP } from '../../../src/core';
import { FIELD, newState, update } from '../../../src/game';

describe('update', () => {
  it('moves the square by its speed in one second', () => {
    const s = newState(), x0 = s.x;
    for (let i = 0; i < 60; i++) update(s, { dx: 1, dy: 0 }, TUNING, STEP);
    expect(s.x - x0).toBeCloseTo(TUNING.speed, 6);
    expect(s.t).toBeCloseTo(1, 6);
  });

  it('keeps the square inside the field', () => {
    const s = newState();
    for (let i = 0; i < 600; i++) update(s, { dx: -1, dy: 1 }, TUNING, STEP);
    expect(s.x).toBe(0);
    expect(s.y).toBe(FIELD.h - FIELD.size);
  });
});
