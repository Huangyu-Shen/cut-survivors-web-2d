import { describe, expect, it, vi } from 'vitest';
import { Container, Graphics } from 'pixi.js';
import { CARD, INK, ORANGE, makeEvents } from '../../../src/core';
import {
  AI_TUNING, BOSSES, BOSS_SCALING, DIFFICULTY, BOSS_SUMMON_TUNING, BULLETS, CHARACTERS, COMBAT_TUNING,
  CUT_MOVES, CUT_TUNING, DEBUFF_TUNING, ENEMIES, FIELD_TUNING, LAYERS, LOOT,
  PICKUP_TUNING, SUMMON_TUNING, TRIGGER_TUNING, XP_CURVE, ZONE_TUNING,  ENEMY, RENDER_LOOKS,
} from '../../../src/content';
import {
  EVT_BLOCK, EVT_BOSS_DEATH, EVT_BURST, EVT_CRIT, EVT_CUT, EVT_DODGE, EVT_EXPLOSION, EVT_HAZARD_IMPACT,
  EVT_HERO_HURT, EVT_HIT, EVT_KILL, EVT_PICKUP, EVT_SHIELD_BREAK, createRun, enterPortal, stepRun,
  type ActiveWarning, type ExpandingRingAction, type RearrangeAction, type Run,
} from '../../../src/game';
import { EFFECT_PLACEMENT, ENEMY_IMPACT, EVENT_LOOK, LAYER_ORDER, dashCaps, dispatchEvents, friendlyImpact, makeCamera, makeHero, makeLayers, makeNumbers, makeTracker, orbitRing, type EventContext, type EventSinks } from '../../../src/render/fx';
import { bossLayers, enemyShape } from '../../../src/render/looks';
import { ACTOR_ORDER } from '../../../src/render/stage';
import { actionWarnings, pullFlows, warningShapes } from '../../../src/render/warnings';
import { bossPlate, hudDebuffs } from '../../../src/app/hud-view';
import { createPrefsStore } from '../../../src/platform';
import { legacyCards, teachBoss } from '../../fixtures/legacy-cards';

describe('battle layer order (R16)', () => {
  it('lists the layers bottom to top: ground, zones, crowd, friendly attacks, warnings, actors, bursts, numbers, hero', () => {
    // bursts holds only enemy impacts and the big moments; what the player scatters sits in strikes.
    expect([...LAYER_ORDER]).toEqual(['zones', 'crowd', 'strikes', 'warnings', 'actors', 'bursts', 'numbers', 'drops', 'hero']);
  });

  it('gives every layer a strictly higher zIndex than the one below it', () => {
    const layers = makeLayers();
    const z = LAYER_ORDER.map(name => layers[name].zIndex);
    z.forEach((value, i) => { if (i) expect(value).toBeGreaterThan(z[i - 1]!); });
  });

  it('keeps portal, merchant, elites, BOSS, warnings and numbers above the crowd and the friendly zones', () => {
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

  it('draws the player\'s effects under the warnings and the actors, enemy impacts above them (R2)', () => {
    const layers = makeLayers();
    expect(EFFECT_PLACEMENT.strikes).toEqual(expect.arrayContaining(['attacks', 'scraps']));
    expect(EFFECT_PLACEMENT.bursts).toEqual(['bursts']);
    expect(layers.strikes.zIndex).toBeLessThan(layers.warnings.zIndex);
    expect(layers.strikes.zIndex).toBeLessThan(layers.actors.zIndex);
    expect(layers.bursts.zIndex).toBeGreaterThan(layers.actors.zIndex);
  });

  it('keeps summons above pickups and below elites inside the actors layer (plan U13)', () => {
    const at = (name: string) => ACTOR_ORDER.indexOf(name as (typeof ACTOR_ORDER)[number]);
    expect(at('summonLayer')).toBeGreaterThan(at('pickupLayer'));
    expect(at('summonLayer')).toBeLessThan(at('eliteLayer'));
    expect(at('summonLayer')).toBeLessThan(at('bossSlot'));
  });

  it('draws the hero above everything else on the battlefield (H-R1)', () => {
    const layers = makeLayers();
    for (const name of LAYER_ORDER) if (name !== 'hero') expect(layers.hero.zIndex).toBeGreaterThan(layers[name].zIndex);
    expect([...ACTOR_ORDER] as string[]).not.toContain('hero');
  });
});

function sinks() {
  return {
    attacks: { slash: vi.fn(), pulse: vi.fn(), bolt: vi.fn(), blast: vi.fn(), block: vi.fn() },
    scraps: { shred: vi.fn(), impact: vi.fn() },
    bursts: { shred: vi.fn(), impact: vi.fn(), collapse: vi.fn() },
    camera: { shake: vi.fn() },
    numbers: { add: vi.fn() },
  } satisfies EventSinks;
}
const ctx = (over: Partial<EventContext> = {}): EventContext => ({
  hero: { x: 0, y: 0 }, elites: [], looks: RENDER_LOOKS.effects, radiusOf: (_k, boss) => (boss ? 96 : 30), colorOf: () => '#D8381F', ...over,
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
    expect(s.numbers.add).toHaveBeenCalledWith(0, -RENDER_LOOKS.hero.number_lift, 0, 'dodge');
    expect(s.numbers.add).toHaveBeenCalledWith(0, -RENDER_LOOKS.hero.number_lift, 9, 'hurt');
  });

  it('runs impact, explosion, pickup and cut looks', () => {
    const e = makeEvents(16), s = sinks();
    e.push(EVT_HAZARD_IMPACT, 10, 10, 20);
    e.push(EVT_EXPLOSION, 0, 0, 0);
    e.push(EVT_PICKUP, 0, 0, 0);
    e.push(EVT_CUT, 0, 0, 0);
    expect(() => dispatchEvents(e, [], s, ctx())).not.toThrow();
    expect(s.bursts.impact).toHaveBeenCalledWith(10, 10, EVENT_LOOK.impact, ENEMY_IMPACT);
    expect(s.scraps.shred).toHaveBeenCalled(); // pickup and cut paper is the player's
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
    expect(s.bursts.shred).toHaveBeenCalledTimes(1); // the elite
    expect(s.scraps.shred).toHaveBeenCalledTimes(1); // the plain kill
  });

  it('draws a fireball burst below the hero in player colours only, never as an enemy impact (R1, AE1)', () => {
    const e = makeEvents(4), s = sinks();
    e.push(EVT_BURST, 40, 50, 10);
    dispatchEvents(e, [], s, ctx());
    expect(s.bursts.impact).not.toHaveBeenCalled();
    expect(s.scraps.impact).toHaveBeenCalledWith(40, 50, RENDER_LOOKS.effects.impact_min_radius, friendlyImpact(ORANGE));
    const tones = friendlyImpact(ORANGE);
    for (const paint of [tones.edge, tones.core, ...tones.scraps]) expect(Object.values(ENEMY).flat()).not.toContain(paint);
  });

  it('keeps hazard impacts in enemy colours on the top layer, and level-ups there too', () => {
    const e = makeEvents(4), s = sinks();
    e.push(EVT_HAZARD_IMPACT, 1, 2, 0);
    dispatchEvents(e, [], s, ctx());
    expect(s.scraps.impact).not.toHaveBeenCalled();
    expect(s.bursts.impact).toHaveBeenCalledWith(1, 2, EVENT_LOOK.impact, ENEMY_IMPACT);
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
    const t = makeTracker(RENDER_LOOKS.effects.number_capacity);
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

  it('draws the verdict link as three old→new pairs in three colours, matching rule coordinates', () => {
    const centers = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 100 }];
    const rotated = [{ x: 10, y: 10 }, { x: 90, y: 20 }, { x: 20, y: 90 }];
    const link = {
      kind: 'rearrange', castId: 'e', casterId: 1, moveId: 'entry', origin: { x: 0, y: 0 }, target: { x: 10, y: 0 },
      hazards: [], damage: 1, heroRadius: 14, stage: 'link', stageLeft: 0.6, link: 1.2, rotateArc: 1.047,
      centers, rotated, volleyWarning: 1, volleyAngles: [0, 1], volleySpeed: 220, volleyRange: 640, volleyRadius: 10,
    } as unknown as RearrangeAction;
    const lines = actionWarnings([link]);
    expect(lines).toHaveLength(3);
    expect(new Set(lines.map(w => w.color)).size).toBe(3);
    lines.forEach((warning, i) => {
      const shape = warning.shape;
      if (shape.kind !== 'line') throw new Error('link should be a line');
      expect(shape.x).toBe(centers[i]!.x);
      expect(shape.y).toBe(centers[i]!.y);
      expect(shape.x + Math.cos(shape.angle) * shape.length).toBeCloseTo(rotated[i]!.x);
      expect(shape.y + Math.sin(shape.angle) * shape.length).toBeCloseTo(rotated[i]!.y);
    });
  });

  it('caps a dash corridor with circles at both segment ends so render meets the capsule hit test', () => {
    const line = { shape: 'line' as const, x1: 100, y1: 200, x2: 400, y2: 200, halfWidth: 14 };
    const warning = {
      move: { warning: 1, cast: { action: { kind: 'dash' } } }, hazards: [line], t: 0.5,
    } as unknown as ActiveWarning;
    const shape = warningShapes([warning])[0]!;
    expect(shape.dash).toBe(true);
    expect(dashCaps(shape.shape)).toEqual([
      { x: 100, y: 200, r: 14 },
      { x: 400, y: 200, r: 14 },
    ]);
    expect(dashCaps({ kind: 'circle', x: 0, y: 0, r: 10 })).toEqual([]);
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

const CARDS = legacyCards();
const STEP = 1 / 60;

function hunRun(sealed: string[] = []): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 11, xpCurve: XP_CURVE, cards: CARDS,
    enemies: ENEMIES, bullets: BULLETS, loot: LOOT, combat: COMBAT_TUNING, ai: AI_TUNING,
    bossDefs: BOSSES, bossScaling: BOSS_SCALING, difficulty: DIFFICULTY, cutMoves: CUT_MOVES, cutTuning: CUT_TUNING,
    pickupTuning: PICKUP_TUNING, fieldTuning: FIELD_TUNING,
    summonTuning: SUMMON_TUNING, zoneTuning: ZONE_TUNING, debuffTuning: DEBUFF_TUNING,
    triggerTuning: TRIGGER_TUNING, bossSummonTuning: BOSS_SUMMON_TUNING,
  });
  run.player.hp = run.player.maxHp = 10000;
  run.cards.sealed.push(...sealed);
  teachBoss(run, sealed);
  return run;
}

function startBoss(run: Run): void {
  run.boss.portal = { x: run.player.x, y: run.player.y };
  enterPortal(run);
  run.boss.tracks.own.moves = [];
  run.boss.tracks.own.entry = [];
  run.boss.tracks.cut.wait = 0;
  run.boss.gapLeft = 0;
}

function stepUntil(run: Run, done: () => boolean, seconds: number): boolean {
  for (let i = 0; i < Math.ceil(seconds / STEP); i++) {
    if (done()) return true;
    stepRun(run, { x: 0, y: 0 }, STEP);
  }
  return done();
}

describe('U12 readability wiring', () => {
  it('draws the four foot debuff papers above the hero body, not hidden under it', () => {
    const hero = makeHero(RENDER_LOOKS.hero);
    const order = hero.view.children.map(c => c.label);
    const bodyAt = order.indexOf('body'), feetAt = order.indexOf('feet');
    expect(bodyAt).toBeGreaterThanOrEqual(0);
    expect(feetAt).toBeGreaterThan(bodyAt);
    expect(order.indexOf('bar')).toBeGreaterThan(feetAt);
    expect(hero.view.children[feetAt]!.children).toHaveLength(4);
  });

  it('puts a two-ring outline behind the body that never blinks and turns with it (R3)', () => {
    const hero = makeHero(RENDER_LOOKS.hero);
    const order = hero.view.children.map(c => c.label);
    expect(order.indexOf('rim')).toBeGreaterThan(order.indexOf('shield'));
    expect(order.indexOf('rim')).toBeLessThan(order.indexOf('body'));
    const rim = hero.view.children[order.indexOf('rim')]!, body = hero.view.children[order.indexOf('body')]!;
    const state = { vx: 0, vy: 40, hp: 10, maxHp: 10, shield: 0, safe: true, debuffs: [] };
    const seen = new Set<number>();
    for (let i = 0; i < 12; i++) {
      hero.update(state, 1 / 18);
      seen.add(body.alpha);
      expect(rim.alpha).toBe(1);
      expect(rim.scale.x).toBe(body.scale.x);
      expect(rim.y).toBe(body.y);
    }
    expect(seen).toContain(0.35);
    // The same transform order as the body: pieces turn first, then the parent squashes.
    const facing = body.children[0]!.children[0]!.rotation;
    expect(facing).not.toBe(0);
    expect(rim.rotation).toBe(0);
    for (const ring of rim.children) expect(ring.rotation).toBe(facing);
    // Two open rings: neither covers the middle, so a blinking body still shows the table through it.
    const filled = rim.children.flatMap(ring => ring.children).filter(g => g.visible) as Graphics[];
    expect(filled).toHaveLength(2);
    for (const g of filled) expect(g.containsPoint({ x: 0, y: 0 })).toBe(false);
    const paints = filled.map(g => g.context.instructions.map(i => (i as { data: { style: { color: number } } }).data.style.color));
    expect(new Set(paints.flat())).toEqual(new Set([CARD, INK].map(c => parseInt(c.slice(1), 16))));
  });

  it('gives the three BOSS ids three different paper silhouettes', () => {
    const hunter = bossLayers('hunter', 96), prism = bossLayers('prism', 96), core = bossLayers('core', 96);
    expect(new Set([hunter, prism, core].map(l => JSON.stringify([l.wine, l.red, l.ink]))).size).toBe(3);
    expect(hunter.wine).toHaveLength(8);
    expect(prism.wine).toHaveLength(4);
    expect(prism.red).toHaveLength(3);
    expect(core.wine).toHaveLength(8);
    expect(bossLayers('mystery', 96).wine.length).toBeGreaterThan(0);
  });

  it('keeps the critical banner for exactly its notice window, fed by a real stepRun', () => {
    const run = hunRun();
    startBoss(run);
    const boss = run.enemies.enemies.find(e => e.boss)!;
    boss.hp = run.boss.maxHp * 0.49;
    stepRun(run, { x: 0, y: 0 }, STEP);

    const plate = bossPlate(run, [])!;
    expect(plate.noticeLeft).toBeGreaterThan(0);
    stepRun(run, { x: 0, y: 0 }, plate.noticeLeft + 0.05);
    expect(bossPlate(run, [])!.noticeLeft).toBe(0);
  });

  it('reports the live debuff kind and exact remaining seconds in the HUD mapping', () => {
    const run = hunRun(['p_slowaura']);
    startBoss(run);
    expect(stepUntil(run, () => run.debuffs.length > 0, 5)).toBe(true);

    const chips = hudDebuffs(run);
    expect(chips).toHaveLength(1);
    expect(chips[0]!.kind).toBe('slow');
    expect(chips[0]!.shape).toBe('hex');
    expect(chips[0]!.timeLeft).toBeCloseTo(run.debuffs[0]!.timeLeft);
    expect(chips[0]!.maxTime).toBe(DEBUFF_TUNING.maxSeconds);
  });

  it('marks the active cut slot in the strip from a real stepRun state', () => {
    const sealed = ['w_lightbeam', 'w_homing', 's_bull', 'p_slowaura', 'w_drone', 'w_gas'];
    const run = hunRun(sealed);
    startBoss(run);
    expect(stepUntil(run, () => run.boss.warnings.some(w => w.track === 'cut'), 5)).toBe(true);

    const plate = bossPlate(run, [])!;
    expect(plate.castIndex).toBeGreaterThanOrEqual(0);
    expect(run.taken[plate.castIndex]!.affixId).toBe(run.boss.tracks.cut.moves[plate.castIndex]!.cast.cardId);
  });
});

describe('effect preferences (U6/KTD6)', () => {
  it('switching screen shake off clears it but keeps the red hurt edge', () => {
    const camera = makeCamera(1600, 900);
    camera.configure({ shake: false });
    camera.hurt();
    camera.shake(1);
    expect(camera.trauma()).toBe(0);

    const world = new Container();
    camera.update(world, 1 / 60);
    expect(camera.frame.alpha).toBeGreaterThan(0);
    expect(world.position.x).toBe(0);
    expect(world.position.y).toBe(0);
  });

  it('starts shaking again when the switch is turned back on', () => {
    const camera = makeCamera(1600, 900);
    camera.configure({ shake: false });
    camera.hurt();
    camera.configure({ shake: true });
    camera.hurt();
    expect(camera.trauma()).toBeGreaterThan(0);
  });

  it('switching damage numbers off clears them and blocks hit/crit/hurt, but keeps 闪避', () => {
    const numbers = makeNumbers(RENDER_LOOKS.effects.number_capacity);
    numbers.configure({ enabled: false });
    numbers.add(10, 0, 5, 'hit');
    numbers.add(20, 0, 9, 'crit');
    numbers.add(0, 0, 7, 'hurt');
    numbers.add(0, 0, 0, 'dodge');
    expect(numbers.showing()).toBe(1);

    numbers.configure({ enabled: true });
    numbers.add(30, 0, 3, 'hit');
    expect(numbers.showing()).toBe(2);
  });

  it('clears numbers already on screen when the switch goes off', () => {
    const numbers = makeNumbers(RENDER_LOOKS.effects.number_capacity);
    numbers.add(0, 0, 5, 'hit');
    expect(numbers.showing()).toBe(1);
    numbers.configure({ enabled: false });
    expect(numbers.showing()).toBe(0);
  });

  it('keeps both switches through a prefs-store round trip', () => {
    const memory = new Map<string, string>();
    const storage = {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => { memory.set(key, value); },
      removeItem: (key: string) => { memory.delete(key); },
      clear: () => { memory.clear(); },
      key: () => null,
      get length() { return memory.size; },
    } as Storage;
    const store = createPrefsStore(() => storage);
    store.save({ screenShake: false, damageNumbers: false });
    expect(createPrefsStore(() => storage).load()).toMatchObject({ screenShake: false, damageNumbers: false });
  });
});
