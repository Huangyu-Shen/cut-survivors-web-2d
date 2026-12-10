// Area D plan U2 + U10/KTD12: the batch renderer's data table fails loudly on a
// missing or out-of-range key, and every key it declares is actually read. The
// palette block resolves enemy paints and school bottoms through PALETTE.
import { describe, expect, it } from 'vitest';
import looks from '../../../data/render_looks.json';
import { DEBUFF_KINDS, ENEMY, RENDER_LOOKS, SCHOOL_COLORS, SCHOOLS, readRenderLooks } from '../../../src/content';

const copy = (): Record<string, any> => JSON.parse(JSON.stringify(looks));

describe('render looks reader', () => {
  it('reads the shipped table with every key, in ranges', () => {
    expect(RENDER_LOOKS).toEqual(readRenderLooks(looks));
    expect(RENDER_LOOKS.crowd.body_scale).toBeGreaterThan(0);
    expect(RENDER_LOOKS.crowd.body_scale).toBeLessThanOrEqual(1.5);
    expect(RENDER_LOOKS.crowd.fade_share).toBeGreaterThanOrEqual(0);
    expect(RENDER_LOOKS.crowd.fade_share).toBeLessThanOrEqual(0.6);
    expect(RENDER_LOOKS.crowd.facings).toBe(16);
    expect(Number.isInteger(RENDER_LOOKS.pickups.gold_frames)).toBe(true);
  });

  it('reads every key, including the motion and palette values, so no key is an orphan', () => {
    const read = readRenderLooks(looks);
    expect(Object.keys(read).sort()).toEqual(['crowd', 'effects', 'hero', 'motion', 'palette', 'pickups']);
    expect(read.effects).toEqual({
      attack_capacity: 160, burst_pieces: 700, scrap_pieces: 700, wave_capacity: 48,
      number_capacity: 48, crit_slashes: 6, orbit_blades: 8, impact_min_radius: 24,
      budget: {
        ref_radius: 120, cost_min: 0.25, cost_max: 4, limit: 10, reduced_limit: 5, alpha_floor: 0.35,
        size_floor: 0.7, near_radius: 90, near_fade: 60, near_alpha: 0.4, reduced_life: 0.6,
      },
    });
    expect(read.hero).toEqual({ rim_ink: 3, rim_paper: 4, number_lift: 36 });
    expect(Object.keys(read.crowd).sort()).toEqual([
      'atlas_max_scale', 'body_scale', 'crowd_headroom', 'facings', 'fade_share', 'lift',
    ]);
    expect(Object.keys(read.pickups).sort()).toEqual(['bob_amp', 'bob_hz', 'gold_frames', 'gold_spin_hz']);
    expect(Object.keys(read.motion).sort()).toEqual(['snap_distance']);
    expect(Object.keys(read.palette).sort()).toEqual(['enemy', 'schools']);
    expect(Object.keys(read.palette.enemy).sort()).toEqual([
      'aura', 'boss_layers', 'crowd', 'debuffs', 'elite_body', 'elite_core', 'elite_edge',
      'shot_body', 'shot_core', 'shot_edge', 'warning', 'zone',
    ]);
  });

  it('resolves the enemy palette and the seven school bottoms to paint', () => {
    expect(ENEMY.crowd.length).toBeGreaterThanOrEqual(2);
    expect(ENEMY.boss_layers).toHaveLength(3);
    expect(ENEMY.debuffs).toEqual(Object.fromEntries(DEBUFF_KINDS.map(kind => [kind, expect.any(String)])));
    expect(Object.keys(SCHOOL_COLORS).sort()).toEqual([...SCHOOLS].sort());
    for (const paint of [...Object.values(ENEMY.debuffs), ...Object.values(SCHOOL_COLORS), ENEMY.warning, ENEMY.zone]) {
      expect(paint).toMatch(/^#[0-9A-F]{6}$/i);
    }
  });

  it.each([
    ['crowd', null], ['pickups', undefined], ['crowd', 'yes'], ['motion', null], ['palette', null], ['effects', null], ['hero', undefined],
  ])('rejects a missing %s table', (name, value) => {
    const raw = copy();
    raw[name] = value;
    expect(() => readRenderLooks(raw)).toThrow(name);
  });

  it('rejects a palette colour that is not in the shared PALETTE table', () => {
    const bad = copy();
    bad.palette.enemy.warning = 'neon-green';
    expect(() => readRenderLooks(bad)).toThrow(/warning/);
    const badSchool = copy();
    badSchool.palette.schools.precision = 'purple-ish';
    expect(() => readRenderLooks(badSchool)).toThrow(/precision/);
    const noSchool = copy();
    delete noSchool.palette.schools.summon;
    expect(() => readRenderLooks(noSchool)).toThrow(/summon/);
    const twoLayers = copy();
    twoLayers.palette.enemy.boss_layers = ['ink-violet', 'charcoal'];
    expect(() => readRenderLooks(twoLayers)).toThrow(/boss_layers/);
    const noDebuff = copy();
    delete noDebuff.palette.enemy.debuffs.pull;
    expect(() => readRenderLooks(noDebuff)).toThrow(/pull/);
  });

  it.each([
    ['body_scale', 0], ['body_scale', 1.6], ['fade_share', -0.01], ['fade_share', 0.61],
    ['lift', -1], ['crowd_headroom', -1], ['atlas_max_scale', 0.5], ['facings', 0], ['facings', 2.5],
  ])('rejects crowd.%s = %s', (key, value) => {
    const raw = copy();
    raw.crowd[key] = value;
    expect(() => readRenderLooks(raw)).toThrow(key);
  });

  it.each([
    ['bob_amp', -1], ['bob_hz', -1], ['gold_spin_hz', -1], ['gold_frames', 0], ['gold_frames', 1.5], ['bob_amp', '3'],
  ])('rejects pickups.%s = %s', (key, value) => {
    const raw = copy();
    raw.pickups[key] = value;
    expect(() => readRenderLooks(raw)).toThrow(key);
  });

  it.each([
    ['snap_distance', 0], ['snap_distance', -1], ['snap_distance', '120'],
  ])('rejects motion.%s = %s', (key, value) => {
    const raw = copy();
    raw.motion[key] = value;
    expect(() => readRenderLooks(raw)).toThrow(key);
  });

  it.each([
    ['attack_capacity', 0], ['scrap_pieces', 1.5], ['wave_capacity', -1], ['orbit_blades', '8'], ['impact_min_radius', 0],
  ])('rejects effects.%s = %s', (key, value) => {
    const raw = copy();
    raw.effects[key] = value;
    expect(() => readRenderLooks(raw)).toThrow(key);
  });

  it.each([['rim_ink', 0], ['rim_paper', -2], ['number_lift', 0]])('rejects hero.%s = %s', (key, value) => {
    const raw = copy();
    raw.hero[key] = value;
    expect(() => readRenderLooks(raw)).toThrow(key);
  });
});

describe('effect budget table', () => {
  it.each([
    ['limit', 0], ['alpha_floor', 1.5], ['near_radius', 0], ['reduced_limit', 11], ['cost_min', 5], ['reduced_life', undefined],
  ])('rejects effects.budget.%s = %s', (key, value) => {
    const raw = copy();
    raw.effects.budget[key] = value;
    expect(() => readRenderLooks(raw)).toThrow(key === 'cost_min' ? 'cost_min' : key);
  });
});
