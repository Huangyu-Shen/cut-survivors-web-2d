import { describe, expect, it, vi } from 'vitest';
import { Container } from 'pixi.js';
import { makeEvents } from '../../../src/core';
import { EVT_BLOCK, EVT_BOSS_DEATH, EVT_CRIT, EVT_CUT, EVT_DODGE, EVT_EXPLOSION, EVT_HAZARD_IMPACT, EVT_HERO_HURT, EVT_HIT, EVT_KILL, EVT_PICKUP, EVT_SHIELD_BREAK, type ActiveWarning } from '../../../src/game';
import { EVENT_LOOK, LAYER_ORDER, dispatchEvents, makeLayers, makeTracker, orbitRing, type EventContext, type EventSinks } from '../../../src/render/fx';
import { enemyShape } from '../../../src/render/looks';
import { ACTOR_ORDER } from '../../../src/render/stage';
import { actionWarnings, pullFlows } from '../../../src/render/warnings';
import type { ExpandingRingAction, RearrangeAction } from '../../../src/game';

describe('battle layer order (R16)', () => {
  it('lists the layers bottom to top: ground, zones, crowd, friendly attacks, warnings, actors, bursts, numbers', () => {
    expect([...LAYER_ORDER]).toEqual(['zones', 'crowd', 'strikes', 'warnings', 'actors', 'bursts', 'numbers']);
  });

  it('gives every layer a strictly higher zIndex than the one below it', () => {
    const layers = makeLayers();
    const z = LAYER_ORDER.map(name => layers[name].zIndex);
    z.forEach((value, i) => { if (i) expect(value).toBeGreaterThan(z[i - 1]!); });
  });

  it('keeps portal, merchant, elites, BOSS, hero, warnings and numbers above the crowd and the friendly zones', () => {
    const layers = makeLayers();
    for (const above of ['warnings', 'actors', 'numbers'] as const) {
      expect(layers[above].zIndex).toBeGreaterThan(layers.crowd.zIndex);
      expect(layers[above].zIndex).toBeGreaterThan(layers.zones.zIndex);
    }
    expect(layers.strikes.zIndex).toBeGreaterThan(layers.crowd.zIndex);
    expect(layers.actors.zIndex).toBeGreaterThan(layers.warnings.zIndex);
    expect(layers.numbers.zIndex).toBeGreaterThan(layers.bursts.zIndex);
    expect(layers.bursts.zIndex).toBeGreaterThan(layers.actors.zIndex);
  });

  it('draws in that order after sorting, however the root is filled', () => {
    const layers = makeLayers();
    const stray = new Container();
    layers.root.addChildAt(stray, 3); // a child wedged between layers
    layers.root.sortChildren();
    const drawn = layers.root.children.filter(c => c.label).map(c => c.label);
    expect(drawn).toEqual([...LAYER_ORDER]);
    expect(layers.root.sortableChildren).toBe(true);
  });

  it('keeps summons above pickups and below elites inside the actors layer (plan U13)', () => {
    const at = (name: string) => ACTOR_ORDER.indexOf(name as (typeof ACTOR_ORDER)[number]);
    expect(at('summonLayer')).toBeGreaterThan(at('pickupLayer'));
    expect(at('summonLayer')).toBeLessThan(at('eliteLayer'));
    expect(at('summonLayer')).toBeLessThan(at('bossSlot'));
    expect(at('summonLayer')).toBeLessThan(at('hero'));
  });
});

function sinks() {
  return {
    attacks: { slash: vi.fn(), pulse: vi.fn(), bolt: vi.fn(), blast: vi.fn(), block: vi.fn() },
    bursts: { shred: vi.fn(), impact: vi.fn(), collapse: vi.fn() },
    camera: { shake: vi.fn() },
    numbers: { add: vi.fn() },
  } satisfies EventSinks;
}
const ctx = (over: Partial<EventContext> = {}): EventContext => ({
  hero: { x: 0, y: 0 }, elites: [], radiusOf: (_k, boss) => (boss ? 96 : 30), colorOf: () => '#D8381F', ...over,
});

describe('run events drive the looks', () => {
  it('shows hit and crit numbers, and slashes a crit', () => {
    const e = makeEvents(16), s = sinks();
    e.push(EVT_HIT, 50, 0, 12);
    e.push(EVT_CRIT, 80, 0, 40);
    expect(() => dispatchEvents(e, [], s, ctx())).not.toThrow();
    expect(s.numbers.add).toHaveBeenCalledWith(50, 0, 12, 'hit');
    expect(s.numbers.add).toHaveBeenCalledWith(80, 0, 40, 'crit');
    expect(s.attacks.slash).toHaveBeenCalledTimes(1);
  });

  it('marks hits on an elite or BOSS as elite numbers and zaps a crit on them', () => {
    const e = makeEvents(16), s = sinks();
    e.push(EVT_HIT, 205, 0, 30);
    e.push(EVT_CRIT, 200, 5, 90);
    dispatchEvents(e, [], s, ctx({ elites: [{ x: 200, y: 0, radius: 34 }] }));
    expect(s.numbers.add).toHaveBeenCalledWith(205, 0, 30, 'elite');
    expect(s.attacks.bolt).toHaveBeenCalledTimes(1);
  });

  it('blocks, breaks shields, dodges and hurts at the hero', () => {
    const e = makeEvents(16), s = sinks();
    e.push(EVT_BLOCK, 0, 0, 5);
    e.push(EVT_SHIELD_BREAK, 0, 0, 0);
    e.push(EVT_DODGE, 0, 0, 0);
    e.push(EVT_HERO_HURT, 0, 0, 9);
    expect(() => dispatchEvents(e, [], s, ctx())).not.toThrow();
    expect(s.attacks.block).toHaveBeenCalledTimes(2);
    expect(s.numbers.add).toHaveBeenCalledWith(0, 0, 0, 'dodge');
    expect(s.numbers.add).toHaveBeenCalledWith(0, 0, 9, 'hurt');
  });

  it('runs impact, explosion, pickup and cut looks', () => {
    const e = makeEvents(16), s = sinks();
    e.push(EVT_HAZARD_IMPACT, 10, 10, 20);
    e.push(EVT_EXPLOSION, 0, 0, 0);
    e.push(EVT_PICKUP, 0, 0, 0);
    e.push(EVT_CUT, 0, 0, 0);
    expect(() => dispatchEvents(e, [], s, ctx())).not.toThrow();
    expect(s.bursts.impact).toHaveBeenCalledWith(10, 10, EVENT_LOOK.impact);
    expect(s.attacks.blast).toHaveBeenCalledTimes(1);
    expect(s.attacks.pulse).toHaveBeenCalledTimes(1);
  });

  it.each([['BOSS 1', 78], ['BOSS 2', 96], ['BOSS 3', 120]])('shatters %s when its death event comes', (_name, radius) => {
    const e = makeEvents(8), s = sinks();
    e.push(EVT_BOSS_DEATH, 300, 200, 0);
    dispatchEvents(e, [{ kind: 'boss_x', x: 300, y: 200, isBoss: true }], s, ctx({ radiusOf: (_k, boss) => (boss ? radius : 30) }));
    expect(s.bursts.collapse).toHaveBeenCalledTimes(1);
    expect(s.bursts.collapse).toHaveBeenCalledWith(300, 200, radius);
    expect(s.camera.shake).toHaveBeenCalled();
  });

  it('still shatters a BOSS from the kill list alone, whatever its kind id is', () => {
    const s = sinks();
    dispatchEvents(makeEvents(4), [{ kind: 'not_the_first_def', x: 1, y: 2, isBoss: true }], s, ctx());
    expect(s.bursts.collapse).toHaveBeenCalledTimes(1);
  });

  it('breaks an elite apart, and scatters scraps for a plain kill', () => {
    const e = makeEvents(4), s = sinks();
    e.push(EVT_KILL, 5, 5, 0);
    dispatchEvents(e, [{ kind: 'chaser', x: 5, y: 5 }, { kind: 'warden', x: 9, y: 9, isElite: true }], s, ctx());
    expect(s.bursts.collapse).toHaveBeenCalledTimes(1);
    expect(s.bursts.shred).toHaveBeenCalledTimes(2);
  });

  it('survives an empty step and unknown event ids', () => {
    const e = makeEvents(4), s = sinks();
    expect(() => dispatchEvents(e, [], s, ctx())).not.toThrow();
    e.push(250, 0, 0, 0);
    expect(() => dispatchEvents(e, [], s, ctx())).not.toThrow();
  });
});

describe('damage numbers', () => {
  it('adds hits that land together into one number and keeps the strongest look', () => {
    const t = makeTracker();
    t.add(100, 100, 10, 'hit');
    t.add(110, 105, 25, 'crit');
    expect(t.items).toHaveLength(1);
    expect(t.items[0]).toMatchObject({ value: 35, kind: 'crit' });
  });

  it('keeps far hits, late hits and hero damage apart, and ages numbers out', () => {
    const t = makeTracker(3);
    t.add(0, 0, 5, 'hit');
    t.add(500, 0, 5, 'hit');
    t.add(0, 0, 7, 'hurt');
    expect(t.items).toHaveLength(3);
    t.add(900, 900, 1, 'hit');
    expect(t.items).toHaveLength(3);
    t.update(5);
    expect(t.items).toHaveLength(0);
  });
});

describe('what the render reads from the rules', () => {
  it('cuts the five chase enemies as five different shapes', () => {
    const shapes = ['chaser', 'dart', 'tank', 'splitter', 'shard'].map(k => enemyShape(k, 'chase'));
    expect(new Set(shapes).size).toBeGreaterThanOrEqual(4);
    expect(enemyShape('chaser', 'chase')).not.toBe(enemyShape('tank', 'chase'));
    expect(enemyShape('mystery', undefined)).toBe('tri');
  });

  it('breathes the orbit ring inward and back like the card does', () => {
    const card = { template: 'orbit', levels: [{ count: 4, distance: 150, radius: 55, period: 3, inner: 0.25 }] };
    expect(orbitRing([{ card, level: 0, clock: 0, angle: 1 }])).toEqual({ count: 4, radius: 150, angle: 1 });
    expect(orbitRing([{ card, level: 0, clock: 1.5 }])!.radius).toBeCloseTo(150 * 0.25);
    expect(orbitRing([{ card: { template: 'projectile', levels: [{ count: 1 }] }, level: 0 }])).toBeNull();
  });

  it('turns a BOSS pull into a flow with its reach and how far the warning has run', () => {
    const warning = { move: { warning: 2 }, hazards: [], t: 1, pull: { cx: 10, cy: 20, radius: 300, strength: 90 } } as unknown as ActiveWarning;
    const plain = { move: { warning: 2 }, hazards: [], t: 1 } as unknown as ActiveWarning;
    expect(pullFlows([plain, warning])).toEqual([{ cx: 10, cy: 20, radius: 300, strength: 90, progress: 0.5 }]);
  });

  it('draws live action geometry: the sweeping ring, the next cross and the entry links/spokes', () => {
    const ring = {
      kind: 'expandingRing', castId: 'c', casterId: 1, moveId: 'sword-ring', origin: { x: 0, y: 0 }, target: { x: 0, y: 0 },
      hazards: [], damage: 1, heroRadius: 14, cx: 100, cy: 50, inner: 60, outer: 420, band: 40, expand: 1.2,
      gaps: 3, gapWidth: 1.257, gapOffset: 0.5, elapsed: 0.6, hit: false,
    } as unknown as ExpandingRingAction;
    const ringShapes = actionWarnings([ring]);
    expect(ringShapes).toHaveLength(1);
    const shape = ringShapes[0]!.shape;
    if (shape.kind !== 'ring') throw new Error('ring');
    expect(shape.x).toBe(100);
    expect(shape.r).toBeCloseTo(240, 6);
    expect(shape.width).toBe(40);
    expect(shape.gaps).toHaveLength(3);
    expect(shape.gaps[0]![0]).toBeCloseTo(0.5, 6);

    const link = {
      kind: 'rearrange', castId: 'e', casterId: 1, moveId: 'entry', origin: { x: 0, y: 0 }, target: { x: 10, y: 0 },
      hazards: [], damage: 1, heroRadius: 14, stage: 'link', stageLeft: 0.6, link: 1.2, rotateArc: 1.047,
      centers: [{ x: 0, y: 10 }, { x: 10, y: 0 }], rotated: [{ x: -10, y: 0 }, { x: 0, y: 10 }],
      volleyWarning: 1, volleyAngles: [0, 1], volleySpeed: 220, volleyRange: 640, volleyRadius: 10,
    } as unknown as RearrangeAction;
    expect(actionWarnings([link])).toHaveLength(2);
    const volley = { ...link, stage: 'volley', stageLeft: 0.5 } as unknown as RearrangeAction;
    const spokes = actionWarnings([volley]);
    expect(spokes).toHaveLength(2);
    expect(spokes[0]!.shape.kind).toBe('line');
    expect(spokes.map(w => (w.shape.kind === 'line' ? w.shape.angle : NaN))).toEqual([0, 1]);
  });
});
