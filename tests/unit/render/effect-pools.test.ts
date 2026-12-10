// R6: the effects reuse the graphics made at startup, and never grow past the table's caps.
import { describe, expect, it } from 'vitest';
import { Container, Graphics } from 'pixi.js';
import { ORANGE } from '../../../src/core';
import { ENEMY } from '../../../src/content';
import { makeAttacks, makeBursts, friendlyImpact } from '../../../src/render/fx';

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
