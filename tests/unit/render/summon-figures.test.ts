// Area D plan U10: every summon is layered paper, the enemy variants cover exactly the BOSS-cut cards,
// and a figure is baked once per kind and side.
import { Texture, type Container } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { SUMMON_LOOKS } from '../../../src/content';
import { FIGURES, bodyPolys, composeFigure, figureFor } from '../../../src/render/summons/figures';
import { figurePose, freshMemory } from '../../../src/render/summons/figure';
import { makeSummonBaker } from '../../../src/render/summons';
import { FOLLOWS, LAYERS, reach } from '../../../src/render/summons/parts';

const ids = Object.keys(FIGURES);
/** The cards a BOSS or elite can cut into enemy summons (plan BF25). */
const HOSTILE = ['s_cerberus', 's_duck', 's_firefly', 's_hero', 'w_drone', 'w_turret'];
/** Whole outlines stay within this many summon radii; a limb, sword or cape may pass the radius, the trunk may not pass MAIN_REACH. */
const BODY_REACH = 3, MAIN_REACH = 1.6;

describe('summon figures', () => {
  it.each(ids)('%s is cut from at least three layers of paper', id => {
    const spec = FIGURES[id]!;
    expect(spec.parts.length).toBeGreaterThanOrEqual(3);
    expect(new Set(spec.parts.map(p => p.layer)).size).toBeGreaterThanOrEqual(3);
    expect(spec.parts.filter(p => p.main === true)).toHaveLength(1);
  });

  it.each(ids)('%s keeps its body inside a bounded reach with a trunk near the unit circle', id => {
    const spec = FIGURES[id]!, main = spec.parts.find(p => p.main === true)!;
    expect(reach(bodyPolys(spec, SUMMON_LOOKS.states.default_heads))).toBeLessThanOrEqual(BODY_REACH);
    expect(reach(main.polys)).toBeLessThanOrEqual(MAIN_REACH);
    for (const poly of spec.parts.filter(p => p.layer === 'body').flatMap(p => p.polys)) {
      expect(poly.length).toBeGreaterThanOrEqual(3);
      expect(poly.flat().every(Number.isFinite)).toBe(true);
    }
  });

  it('uses only the known layers and follow modes', () => {
    for (const spec of Object.values(FIGURES)) {
      for (const p of spec.parts) {
        expect(LAYERS).toContain(p.layer);
        expect(FOLLOWS).toContain(p.follow);
        expect(p.alpha).toBeGreaterThan(0);
        expect(p.alpha).toBeLessThanOrEqual(1);
      }
    }
  });

  it('gives enemy variants to exactly the six BOSS-cut cards, with the same outline and different paper', () => {
    expect(ids.filter(id => FIGURES[id]!.hostile).sort()).toEqual(HOSTILE);
    for (const id of HOSTILE) {
      const ally = composeFigure(id, 'ally'), enemy = composeFigure(id, 'enemy');
      const outline = (parts: ReturnType<typeof composeFigure>): string => JSON.stringify(parts.filter(p => !p.underlay).map(p => [p.id, p.polys]));
      expect(outline(enemy)).toBe(outline(ally));
      expect(enemy.filter(p => p.underlay).map(p => p.id).sort()).toEqual([`${figureFor(id).parts.find(p => p.main)!.id}_edge`, 'cut_0', 'cut_1'].sort());
      expect(ally.filter(p => p.underlay)).toHaveLength(1);
      expect(new Set(enemy.map(p => p.color))).not.toEqual(new Set(ally.map(p => p.color)));
    }
  });

  it('animates only tags figurePose knows, and every pose tag is used by some figure', () => {
    const known = new Set(Object.keys(figurePose({ id: 1, kind: 's_bull', facing: 0, cooldownLeft: 0, timeLeft: 1, maxTime: 1 }, freshMemory({ cooldownLeft: 0 }), 0).tags));
    const used = new Set(Object.values(FIGURES).flatMap(f => f.parts.flatMap(p => (p.tag === undefined ? [] : [p.tag]))));
    expect([...used].filter(tag => !known.has(tag))).toEqual([]);
    expect([...known].filter(tag => !used.has(tag))).toEqual([]);
  });

  it('falls back to a plain disc for a kind with no figure of its own', () => {
    expect(figureFor('not_a_card').parts.map(p => p.layer)).toEqual(['shadow', 'body', 'detail']);
    expect(composeFigure('not_a_card', 'ally').length).toBeGreaterThan(0);
  });
});

describe('summon baker', () => {
  const counting = (): { bake: (node: Container) => Texture; calls: () => number } => {
    let n = 0;
    return { bake: () => { n++; return Texture.EMPTY; }, calls: () => n };
  };

  it('bakes each part of a kind and side once, however often it is asked', () => {
    const { bake, calls } = counting(), baker = makeSummonBaker(bake);
    const first = baker.figure('s_duck', 'ally');
    const baked = calls();
    expect(baked).toBe(composeFigure('s_duck', 'ally').length);
    expect(baker.figure('s_duck', 'ally')).toBe(first);
    expect(baker.figure('s_duck', 'ally')).toBe(first);
    expect(calls()).toBe(baked);
    expect(baker.size()).toBe(1);
  });

  it('bakes the other side and other kinds separately', () => {
    const { bake, calls } = counting(), baker = makeSummonBaker(bake);
    baker.figure('s_duck', 'ally');
    const afterAlly = calls();
    baker.figure('s_duck', 'enemy');
    expect(calls()).toBe(afterAlly + composeFigure('s_duck', 'enemy').length);
    baker.figure('s_bull', 'ally');
    expect(baker.size()).toBe(3);
  });

  it('anchors every part at its own origin, which may lie outside a limb or a rotated ear', () => {
    const baker = makeSummonBaker(() => Texture.EMPTY);
    for (const id of ids) {
      for (const part of baker.figure(id, 'ally').parts) expect(part.anchor.every(Number.isFinite)).toBe(true);
    }
    const barrel = baker.figure('w_turret', 'ally').parts.find(p => p.id === 'barrel')!;
    expect(barrel.anchor[0]).toBeLessThan(0.1);
    const hull = baker.figure('w_drone', 'ally').parts.find(p => p.id === 'hull')!;
    expect(hull.anchor[0]).toBeGreaterThan(0.3);
    expect(hull.anchor[0]).toBeLessThan(0.7);
  });
});
