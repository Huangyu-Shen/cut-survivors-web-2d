// R6: the effects reuse the graphics made at startup, and never grow past the table's caps.
import { describe, expect, it } from 'vitest';
import { Container, Graphics } from 'pixi.js';
import { ORANGE } from '../../../src/core';
import { ENEMY } from '../../../src/content';
import { RENDER_LOOKS } from '../../../src/content';
import { makeAttacks, makeBudget, makeBursts, friendlyImpact } from '../../../src/render/fx';

const rings = (view: Container): Graphics[] => view.children[0]!.children as Graphics[];

describe('attack pool', () => {
  it('keeps the same four shapes through a thousand blasts', () => {
    const attacks = makeAttacks({ capacity: 4 });
    const born = new Set(attacks.view.children);
    for (let i = 0; i < 1000; i++) attacks.blast(i, i, 40);
    expect(attacks.view.children).toHaveLength(4);
    for (const node of attacks.view.children) expect(born.has(node)).toBe(true);
    expect(attacks.created()).toBe(0);
  });

  it('hides a finished shape without destroying it, and uses it again', () => {
    const attacks = makeAttacks({ capacity: 2 });
    attacks.blast(0, 0, 40);
    const used = attacks.view.children.find(n => n.visible)!;
    attacks.update(10);
    expect(used.visible).toBe(false);
    expect(used.destroyed).toBe(false);
    attacks.ring(0, 0, 40);
    expect(used.visible).toBe(true);
  });

  it('resets what the last use turned, and draws the newest on top', () => {
    const attacks = makeAttacks({ capacity: 1 });
    attacks.beam(0, 0, 1.2, 100, 20);
    attacks.blast(5, 5, 40);
    expect(attacks.view.children[0]!.rotation).toBe(0);
    const two = makeAttacks({ capacity: 2 });
    two.blast(0, 0, 10);
    two.blast(0, 0, 20);
    const first = two.view.children.at(-1);
    two.update(10);
    two.ring(1, 1, 10);
    expect(two.view.children.at(-1)!.visible).toBe(true);
    expect(first!.destroyed).toBe(false);
  });
});

describe('scrap rings and pieces', () => {
  it('redraws the oldest ring when all are busy, and makes nothing new', () => {
    const bursts = makeBursts({ pieces: 8, waves: 3 });
    for (let i = 0; i < 20; i++) bursts.impact(i, 0, 40, friendlyImpact(ORANGE));
    expect(rings(bursts.view)).toHaveLength(3);
    expect(rings(bursts.view).filter(g => g.visible)).toHaveLength(3);
    expect(bursts.showing()).toBe(8);
    expect(bursts.created()).toBe(0);
  });

  it('throws only the colours it was given', () => {
    const bursts = makeBursts({ pieces: 32, waves: 4 });
    const tones = friendlyImpact(ORANGE);
    bursts.impact(0, 0, 40, tones);
    const allowed = tones.scraps.map(c => parseInt(c.slice(1), 16));
    const tints = bursts.view.children.slice(1).filter(c => c.visible).map(c => (c as Graphics).tint);
    expect(tints.length).toBeGreaterThan(0);
    for (const tint of tints) expect(allowed).toContain(tint);
    const warning = parseInt(ENEMY.warning.slice(1), 16);
    for (const ring of rings(bursts.view).filter(g => g.visible)) {
      for (const step of ring.context.instructions) expect((step as { data: { style: { color: number } } }).data.style.color).not.toBe(warning);
    }
  });
});

describe('effects share the budget', () => {
  const look = RENDER_LOOKS.effects.budget;
  const shapes = (view: { children: unknown[] }) => view.children as Graphics[];

  it('draws a blast past the limit fainter and smaller, but still shows it (AE3)', () => {
    const budget = makeBudget(look, false);
    const attacks = makeAttacks({ capacity: 32, budget });
    attacks.blast(0, 0, look.ref_radius, ORANGE);
    const first = shapes(attacks.view).at(-1)!;
    for (let i = 0; i < look.limit; i++) attacks.blast(0, 0, look.ref_radius, ORANGE);
    const last = shapes(attacks.view).at(-1)!;
    expect(last.visible).toBe(true);
    expect(last.alpha).toBeGreaterThan(0);
    expect(last.alpha).toBeLessThan(first.alpha);
    expect(last.scale.x).toBeLessThan(1);
    expect(last.scale.x).toBeGreaterThanOrEqual(look.size_floor);
    attacks.pulse(0, 0, 100);
    expect(shapes(attacks.view).at(-1)!.scale.x).toBe(1);
  });

  it('gives the room back when the oldest shape is reused or ends', () => {
    const budget = makeBudget(look, false);
    const attacks = makeAttacks({ capacity: 2, budget });
    for (let i = 0; i < 1000; i++) attacks.blast(0, 0, look.ref_radius);
    expect(budget.stats()).toMatchObject({ load: 2, big: 2 });
    attacks.update(10);
    expect(budget.stats()).toMatchObject({ load: 0, big: 0 });
    const bursts = makeBursts({ pieces: 8, waves: 3, budget });
    for (let i = 0; i < 100; i++) bursts.impact(0, 0, look.ref_radius, friendlyImpact(ORANGE));
    bursts.update(10);
    expect(budget.stats()).toMatchObject({ load: 0, big: 0 });
  });
});
