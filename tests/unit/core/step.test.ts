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
});
