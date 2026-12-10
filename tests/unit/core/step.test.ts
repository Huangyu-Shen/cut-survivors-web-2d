import { describe, expect, it } from 'vitest';
import { STEP, makeFixedStep } from '../../../src/core';

describe('makeFixedStep', () => {
  it('runs whole steps and keeps the rest for the next frame', () => {
    let runs = 0;
    const advance = makeFixedStep(() => { runs++; });
    advance(STEP * 1.5);
    expect(runs).toBe(1);
    advance(STEP * 0.6);
    expect(runs).toBe(2);
  });

  it('never fast-forwards after a stall', () => {
    let runs = 0;
    makeFixedStep(() => { runs++; })(10);
    expect(runs).toBeLessThanOrEqual(15);
  });

  it('Covers F-AE2. answers how far the game is between the last two steps', () => {
    const advance = makeFixedStep(() => undefined);
    expect(advance(STEP)).toBeCloseTo(0, 10); // a whole step just ran
    expect(advance(STEP * 0.5)).toBeCloseTo(0.5, 10); // half a step of frame time
    const long = advance(10);
    expect(long).toBeGreaterThanOrEqual(0);
    expect(long).toBeLessThan(1); // a capped frame still answers inside one step
  });
});
