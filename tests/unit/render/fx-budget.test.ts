// Area G R4/R5: the budget of the player's large effects.
import { describe, expect, it } from 'vitest';
import { RENDER_LOOKS } from '../../../src/content';
import { makeBudget } from '../../../src/render/fx';

const look = RENDER_LOOKS.effects.budget;
const make = (reduced = false) => makeBudget(look, reduced);
/** Fills the budget exactly to its limit with the largest effects, far from the hero. */
const fill = (budget: ReturnType<typeof make>, x = 600, y = 0) =>
  Array.from({ length: Math.floor(look.limit / look.cost_max) }, () => budget.admit('pulse', x, y, look.ref_radius * 4))
    .concat(Array.from({ length: look.limit % look.cost_max }, () => budget.admit('pulse', x, y, look.ref_radius)));

describe('effect budget', () => {
  it('costs by area between the two bounds', () => {
    const budget = make();
    expect(budget.admit('blast', 0, 0, 1).cost).toBe(look.cost_min);
    expect(budget.admit('blast', 0, 0, look.ref_radius).cost).toBe(1);
    expect(budget.admit('blast', 0, 0, look.ref_radius * 100).cost).toBe(look.cost_max);
  });

  it('draws at full strength within the limit and fainter past it, never below the floors', () => {
    const budget = make();
    fill(budget);
    expect(budget.stats().hits).toBe(0);
    const over = budget.admit('blast', 600, 0, look.ref_radius);
    expect(budget.stats().hits).toBe(1);
    expect(over.fade).toBeLessThan(1);
    expect(over.fade).toBeGreaterThanOrEqual(look.alpha_floor);
    expect(over.size).toBeLessThan(1);
    expect(over.size).toBeGreaterThanOrEqual(look.size_floor);
  });

  it('shrinks only explosions, so the drawn reach of the others stays true', () => {
    const budget = make();
    fill(budget);
    for (const kind of ['pulse', 'ring', 'strike', 'markBurst'] as const) expect(budget.admit(kind, 600, 0, 120).size).toBe(1);
    for (const kind of ['blast', 'impact'] as const) expect(budget.admit(kind, 600, 0, 120).size).toBeLessThan(1);
  });

  it('is empty again once everything is released, even if released twice', () => {
    const budget = make();
    const claims = Array.from({ length: 1000 }, (_, i) => budget.admit('blast', 0, 0, 30 + (i % 7) * 40));
    for (const c of [...claims, ...claims]) budget.release(c);
    expect(budget.stats()).toMatchObject({ load: 0, big: 0 });
  });

  it('charges nothing for an effect centred off screen', () => {
    const budget = make();
    budget.focus(0, 0, 1600, 900);
    expect(budget.admit('blast', 801, 0, 120).cost).toBe(0);
    expect(budget.admit('blast', 0, 449, 120).cost).toBe(1);
  });

  it('fades what is beside the hero only while over the limit', () => {
    const budget = make();
    budget.focus(0, 0, 1600, 900);
    const own = budget.admit('pulse', 0, 0, 120);
    expect(budget.alpha(own, 0.8)).toBe(0.8);
    const filled = fill(budget);
    expect(budget.alpha(own, 0.8)).toBeCloseTo(0.8 * look.near_alpha);
    for (const c of filled) budget.release(c);
    expect(budget.alpha(own, 0.8)).toBe(0.8);
  });

  it('returns to full strength across the fade band', () => {
    const budget = make();
    budget.focus(0, 0, 1600, 900);
    fill(budget);
    // r = 0 so the distance is the centre's own.
    const at = (d: number) => { const c = budget.admit('pulse', d, 0, 0); return budget.alpha(c, 1) / c.fade; };
    expect(at(look.near_radius)).toBeCloseTo(look.near_alpha);
    expect(at(look.near_radius + look.near_fade / 2)).toBeCloseTo((look.near_alpha + 1) / 2);
    expect(at(look.near_radius + look.near_fade + 1)).toBeCloseTo(1);
  });

  it('records the effects beside the hero for one frame at a time', () => {
    const budget = make();
    budget.focus(0, 0, 1600, 900);
    fill(budget);
    const near = budget.admit('blast', 0, 0, 120);
    budget.frame();
    budget.alpha(near, 1);
    expect(budget.stats().nearCount).toBe(0);
    budget.aged(near, 1);
    const s = budget.stats();
    expect(s.nearCount).toBe(1);
    expect(s.nearAlpha).toBeCloseTo(s.nearAlphaUndimmed * look.near_alpha);
    budget.frame();
    expect(budget.stats().nearCount).toBe(0);
  });

  it('uses the lower limit and shorter lives under reduced motion', () => {
    const calm = make(true);
    for (let i = 0; i < look.reduced_limit; i++) calm.admit('pulse', 0, 0, look.ref_radius);
    expect(calm.stats().hits).toBe(0);
    calm.admit('pulse', 0, 0, look.ref_radius);
    expect(calm.stats().hits).toBe(1);
    expect(calm.life(1)).toBe(look.reduced_life);
    expect(make().life(1)).toBe(1);
  });
});
