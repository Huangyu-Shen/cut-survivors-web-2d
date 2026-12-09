// Area D plan U11: how a summon's state shows on its paper. figurePose is pure, so the
// numbers are asserted directly; the pooled figure then has to apply them to sprites.
import { Container, Texture } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { PALETTE, SUMMON_LOOKS, SUMMON_TUNING } from '../../../src/content';
import type { SummonInstance } from '../../../src/game';
import { figurePose, freshMemory, makeFigurePool, type PoseInput } from '../../../src/render/summons/figure';
import { makeSummonBaker } from '../../../src/render/summons';
import { FIGURES } from '../../../src/render/summons/figures';

const S = SUMMON_LOOKS.states;
const base = (kind: string, over: Partial<PoseInput> = {}): PoseInput => ({ id: 1, kind, facing: 0, cooldownLeft: 0, timeLeft: 5, maxTime: 5, ...over });
const pose = (summon: PoseInput, t = 0.3) => figurePose(summon, freshMemory(summon), t);
const full = (kind: string, over: Partial<SummonInstance> = {}): SummonInstance => ({
  id: 1, kind, cardId: kind, source: 0, x: 100, y: 200, facing: 0, hp: 1, maxHp: 1, radius: 12, timeLeft: 5, maxTime: 5, cooldownLeft: 0, damage: 1, ...over,
});

describe('hopper', () => {
  const row = { hopHeight: 60 };

  it('stays level on the ground with its shadow at full size', () => {
    const p = pose(base('s_hopper', { row, hopZ: 0 }));
    expect(p.lift).toBe(0);
    expect(p.shadowScale).toBe(1);
  });

  it('rises by hopZ at the top of a hop while the shadow shrinks to its floor', () => {
    const p = pose(base('s_hopper', { row, hopZ: 60, phase: 'hop' }));
    expect(p.lift).toBe(60);
    expect(p.shadowScale).toBeCloseTo(S.hop_shadow_min);
    expect(p.stretchX).toBeGreaterThan(1);
    expect(p.tags.ear_l!.rotation).toBeLessThan(0);
    expect(p.tags.ear_r!.rotation).toBeGreaterThan(0);
  });

  it('keeps the ground shadow where it was while the body leaves the ground', () => {
    const pool = makeFigurePool(makeSummonBaker(() => Texture.EMPTY), new Container());
    const shadowAt = (hopZ: number) => {
      pool.begin();
      const figure = pool.acquire(full('s_hopper', { hopZ, row, phase: 'hop' }));
      figure.update(full('s_hopper', { hopZ, row, phase: 'hop' }), 0.3);
      pool.end();
      const [shadow, ...rest] = figure.view.children;
      return { shadow: [shadow!.x, shadow!.y], top: Math.min(...rest.filter(c => c.visible).map(c => c.y)) };
    };
    const ground = shadowAt(0), air = shadowAt(60);
    expect(air.shadow).toEqual(ground.shadow);
    expect(air.top).toBeLessThan(ground.top - 50);
  });

  it('squashes for a moment after landing, then recovers', () => {
    const landed = base('s_hopper', { row, cooldownLeft: 0.4 });
    const start = figurePose(landed, { cooldownLeft: 0, kickAt: Number.NEGATIVE_INFINITY }, 10);
    const mid = figurePose(landed, start.next, 10 + S.kick_seconds / 2);
    const after = figurePose(landed, mid.next, 10 + S.kick_seconds * 2);
    expect(mid.stretchX).toBeGreaterThan(1);
    expect(mid.stretchY).toBeLessThan(1);
    expect(after.stretchX).toBe(1);
  });
});

describe('bull', () => {
  const row = { chargeInterval: 2.5 };

  it('leans into a charge and leaves three fading trail strips', () => {
    const p = pose(base('s_bull', { row, phase: 'charge' }));
    expect(p.stretchX).toBe(S.charge_lean);
    expect(p.tags.trail1!.visible && p.tags.trail2!.visible && p.tags.trail3!.visible).toBe(true);
    expect(p.tags.trail1!.alpha).toBeGreaterThan(p.tags.trail3!.alpha);
  });

  it('squats and shakes just before the charge, and only then', () => {
    const squat = pose(base('s_bull', { row, cooldownLeft: 2.5 * S.windup_share * 0.5, speed: 100 }));
    expect(squat.stretchY).toBe(S.windup_squat);
    expect(squat.shakeX).not.toBe(0);
    const early = pose(base('s_bull', { row, cooldownLeft: 2.5 * S.windup_share * 1.5 }));
    expect([early.stretchX, early.stretchY, early.shakeX]).toEqual([1, 1, 0]);
    expect(early.tags.trail1!.visible).toBe(false);
  });
});

describe('firefly', () => {
  it('draws a child smaller by the rules\' split share, with one wing and no tail light', () => {
    const child = pose(base('s_firefly', { splitDone: true })), parent = pose(base('s_firefly'));
    expect(child.size).toBe(SUMMON_TUNING.splitChildShare);
    expect(child.tags.glow!.visible).toBe(false);
    expect(child.tags.wing_r!.visible).toBe(false);
    expect(parent.size).toBe(1);
    expect(parent.tags.glow!.visible && parent.tags.wing_r!.visible).toBe(true);
  });
});

describe('imp', () => {
  const left = (share: number): PoseInput => base('s_imp', { timeLeft: 5 * share, maxTime: 5 });

  it('does not flash while there is plenty of time', () => {
    const p = pose(left(S.imp_alarm_share * 1.5));
    expect(p.alarmHz).toBe(0);
    expect(p.tags.alarm_a!.visible || p.tags.alarm_b!.visible).toBe(false);
  });

  it('alternates its two flash papers over time once it is about to go', () => {
    const seen = new Set<string>();
    for (let t = 0; t < 1; t += 0.02) {
      const p = pose(left(S.imp_alarm_share * 0.5), t);
      seen.add(`${p.tags.alarm_a!.visible}/${p.tags.alarm_b!.visible}`);
    }
    expect(seen).toEqual(new Set(['true/false', 'false/true']));
  });

  it('flashes faster the less time is left, from the data minimum to the data maximum', () => {
    expect(pose(left(S.imp_alarm_share * 0.999)).alarmHz).toBeCloseTo(S.imp_flash_hz_min, 1);
    expect(pose(left(S.imp_alarm_share * 0.5)).alarmHz).toBeGreaterThan(S.imp_flash_hz_min);
    expect(pose(left(0)).alarmHz).toBe(S.imp_flash_hz_max);
  });

  it('flashes with the card and orange papers, never red', () => {
    const parts = makeSummonBaker(() => Texture.EMPTY).figure('s_imp', 'ally').parts, colour = (id: string) => parts.find(p => p.id === id)!.color;
    expect(colour('alarm_a')).toBe(PALETTE.card);
    expect(colour('alarm_b')).toBe(PALETTE.orange);
    for (const part of parts) expect([PALETTE.red, PALETTE.wine]).not.toContain(part.color);
  });
});

describe('cerberus', () => {
  it('draws the heads the card row says, three when it does not say', () => {
    expect(pose(base('s_cerberus', { row: { headCount: 4 } })).heads).toBe(4);
    expect(pose(base('s_cerberus', { row: {} })).heads).toBe(S.default_heads);
    expect(pose(base('s_cerberus')).heads).toBe(S.default_heads);
    expect(pose(base('s_cerberus', { row: { headCount: 99 } })).heads).toBe(S.max_heads);
  });

  it('shows exactly that many head sprites', () => {
    const pool = makeFigurePool(makeSummonBaker(() => Texture.EMPTY), new Container());
    const shown = (row?: Record<string, number>): number => {
      pool.begin();
      const summon = full('s_cerberus', row ? { row } : {});
      const figure = pool.acquire(summon);
      figure.update(summon, 0.3);
      pool.end();
      return figure.view.children.filter(c => c.visible).length;
    };
    // The flame on each head is hidden between breaths, so only the untagged head parts count.
    const headParts = FIGURES.s_cerberus!.parts.filter(p => p.repeat === 'heads' && p.tag === undefined).length;
    expect(shown({ headCount: 4 }) - shown()).toBe(headParts);
    expect(shown({ headCount: 4 }) - shown({ headCount: 3 })).toBe(headParts);
  });
});

describe('moving and standing', () => {
  it.each(['w_turret', 's_mistletoe', 's_boar', 's_cerberus'])('%s does not float while it stands still', kind => {
    for (const speed of [undefined, 0]) {
      for (let t = 0; t < 2; t += 0.1) expect(pose(base(kind, speed === undefined ? {} : { speed }), t).bob).toBe(0);
    }
  });

  it('floats once it moves, and waddles instead of floating if it is a duck', () => {
    const bobs = [0.1, 0.2, 0.3, 0.4].map(t => pose(base('w_drone', { speed: 200 }), t).bob);
    expect(Math.max(...bobs.map(Math.abs))).toBeGreaterThan(0);
    expect(Math.max(...bobs.map(Math.abs))).toBeLessThanOrEqual(S.bob_amp);
    const duck = pose(base('s_duck', { speed: 200 }), 0.1);
    expect(duck.bob).toBe(0);
    expect(duck.sway).not.toBe(0);
    expect(Math.abs(duck.sway)).toBeLessThanOrEqual(S.waddle_rad);
    expect(pose(base('s_duck'), 0.1).sway).toBe(0);
  });
});

describe('kick', () => {
  const fired = base('w_turret', { cooldownLeft: 1.2 });

  it('starts once when the cooldown goes up and ends after kick_seconds', () => {
    const none = figurePose(base('w_turret'), freshMemory(base('w_turret')), 5);
    expect(none.tags.barrel!.dx).toBeCloseTo(0);
    const start = figurePose(fired, { cooldownLeft: 0, kickAt: Number.NEGATIVE_INFINITY }, 5);
    const mid = figurePose({ ...fired, cooldownLeft: 1.1 }, start.next, 5 + S.kick_seconds / 2);
    const end = figurePose({ ...fired, cooldownLeft: 0.9 }, mid.next, 5 + S.kick_seconds + 0.01);
    expect(mid.tags.barrel!.dx).toBeCloseTo(-S.kick_reach);
    expect(end.tags.barrel!.dx).toBeCloseTo(0);
  });

  it('does not start from the first cooldown a summon is seen with', () => {
    expect(figurePose(fired, freshMemory(fired), 5 + S.kick_seconds / 2).tags.barrel!.dx).toBeCloseTo(0);
  });

  it('jerks the beak forward, opens petals, bursts the ice ring, swings the sword and shows the flame', () => {
    const at = (kind: string) => figurePose({ ...base(kind), cooldownLeft: 1 }, { cooldownLeft: 0, kickAt: Number.NEGATIVE_INFINITY }, 0).next;
    const mid = (kind: string) => figurePose({ ...base(kind), cooldownLeft: 1 }, at(kind), S.kick_seconds / 2).tags;
    expect(mid('s_duck').beak!.dx).toBeCloseTo(S.kick_reach);
    expect(mid('s_mistletoe').petal!.scale).toBeCloseTo(1 + S.petal_open);
    expect(mid('s_boar').ring!.scale).toBeCloseTo(1 + S.ring_burst);
    expect(mid('s_hero').blade!.rotation).toBeCloseTo(S.swing_rad);
    expect(mid('s_cerberus').flame!.visible).toBe(true);
    expect(pose(base('s_cerberus')).tags.flame!.visible).toBe(false);
  });
});

describe('pausing', () => {
  it('holds the same pose at the same time, so a frozen clock freezes the figure', () => {
    const summon = base('s_bull', { row: { chargeInterval: 2.5 }, cooldownLeft: 0.4, speed: 100 });
    const a = figurePose(summon, freshMemory(summon), 3.3), b = figurePose(summon, a.next, 3.3);
    expect({ ...b, next: null }).toEqual({ ...a, next: null });
  });

  it('keeps sprites where they are when the clock does not move', () => {
    const pool = makeFigurePool(makeSummonBaker(() => Texture.EMPTY), new Container());
    const summon = full('s_duck', { speed: 200 });
    const snapshot = () => {
      pool.begin();
      const figure = pool.acquire(summon);
      figure.update(summon, 2);
      pool.end();
      return JSON.stringify(figure.view.children.map(c => [c.x, c.y, c.rotation, c.visible]));
    };
    expect(snapshot()).toBe(snapshot());
  });
});

describe('pooled figures', () => {
  it('turns toward the summon\'s facing in the very frame it is placed', () => {
    const layer = new Container(), pool = makeFigurePool(makeSummonBaker(() => Texture.EMPTY), layer);
    pool.begin();
    const summon = full('w_turret', { facing: Math.PI });
    const figure = pool.acquire(summon);
    figure.update(summon, 0);
    pool.end();
    const barrel = figure.view.children.find(c => c.visible && Math.abs(c.rotation - Math.PI) < 1e-9);
    expect(barrel).toBeDefined();
  });

  it('reuses a figure per kind and side and hides the ones nobody asked for', () => {
    const layer = new Container(), pool = makeFigurePool(makeSummonBaker(() => Texture.EMPTY), layer);
    const run = (list: SummonInstance[]) => {
      pool.begin();
      for (const s of list) pool.acquire(s);
      pool.end();
    };
    run([full('s_duck', { id: 1 }), full('s_duck', { id: 2 }), full('s_duck', { id: 3, fromCut: true })]);
    expect(layer.children).toHaveLength(3);
    run([full('s_duck', { id: 2 })]);
    expect(layer.children).toHaveLength(3);
    expect(layer.children.filter(c => c.visible)).toHaveLength(1);
    run([full('s_duck', { id: 4 }), full('s_duck', { id: 5 })]);
    expect(layer.children).toHaveLength(3);
  });

  it('does not read a figure handed to a new summon as a kick', () => {
    const pool = makeFigurePool(makeSummonBaker(() => Texture.EMPTY), new Container());
    pool.begin();
    const old = full('w_turret', { id: 1, cooldownLeft: 0 });
    const figure = pool.acquire(old);
    figure.update(old, 1);
    pool.end();
    pool.begin();
    const fresh = full('w_turret', { id: 2, cooldownLeft: 1.2 });
    expect(pool.acquire(fresh)).toBe(figure);
    figure.update(fresh, 1.05);
    const barrels = figure.view.children.map(c => [c.x, c.y]);
    figure.update({ ...fresh, id: 3, cooldownLeft: 1.2 }, 1.05);
    expect(figure.view.children.map(c => [c.x, c.y])).toEqual(barrels);
  });
});
