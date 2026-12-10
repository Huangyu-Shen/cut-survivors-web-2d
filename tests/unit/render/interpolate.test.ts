// Frame-to-frame visual interpolation (Area F U2/KTD2): entities glide between
// the last two fixed steps, a jump past the snap distance teleports instead,
// and an entity nobody remembered is drawn exactly where it is.
import { describe, expect, it } from 'vitest';
import { makeInterpolator } from '../../../src/render/interp';

describe('interpolation between fixed steps', () => {
  it('Covers F-AE2. draws between the remembered and current spot as alpha grows', () => {
    const interp = makeInterpolator(120);
    const e = {};
    interp.remember(e, 0, 0);
    const start = interp.pos(e, 10, 40, 0);
    expect(start[0]).toBeCloseTo(0, 10);
    expect(start[1]).toBeCloseTo(0, 10);
    const mid = interp.pos(e, 10, 40, 0.5);
    expect(mid[0]).toBeCloseTo(5, 10);
    expect(mid[1]).toBeCloseTo(20, 10);
    const end = interp.pos(e, 10, 40, 1);
    expect(end[0]).toBeCloseTo(10, 10);
    expect(end[1]).toBeCloseTo(40, 10);
  });

  it('Covers F-AE2. snaps to the current spot across a jump past the snap distance', () => {
    const interp = makeInterpolator(120);
    const e = {};
    interp.remember(e, 0, 0);
    const spot = interp.pos(e, 500, 60, 0.5);
    expect(spot[0]).toBe(500); // a teleport glides over nothing
    expect(spot[1]).toBeCloseTo(30, 10); // the quiet axis still glides
  });

  it('Covers F-AE2. draws an entity nobody remembered exactly where it is', () => {
    const interp = makeInterpolator(120);
    const spot = interp.pos({}, 7, 9, 0.25);
    expect(spot[0]).toBe(7);
    expect(spot[1]).toBe(9);
  });

  it('Covers F-AE2. remembers again before each step, so the last step is the one interpolated', () => {
    const interp = makeInterpolator(120);
    const e = {};
    interp.remember(e, 0, 0);
    interp.remember(e, 10, 10);
    const spot = interp.pos(e, 20, 20, 0.5);
    expect(spot[0]).toBeCloseTo(15, 10);
    expect(spot[1]).toBeCloseTo(15, 10);
  });
});
