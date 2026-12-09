// U5: the stance traits are data now. The checked-in data must reproduce the
// pre-U5 literals bit for bit, and a different tuning must actually change the
// behaviour, or "data-driven" is decoration.
import { describe, expect, it } from 'vitest';
import { CHARACTERS, LEGACY_LIAN_SHE, LEGACY_ZHUI_FENG, allCards } from '../../../../src/content';
import { buildTrait, type CardWorld, type Point, type Shot } from '../../../../src/game/cards';
import { projectile } from '../../../../src/game/cards/projectile';
import { lianSheTrait, zhuiFengPref } from '../../../../src/game/cards/posture';

function makeWorld(enemy: Point | null, hits: () => boolean = () => false): CardWorld {
  return {
    hero: { x: 0, y: 0, faceX: 1, faceY: 0 },
    nearest: (from, range) => {
      if (!enemy) return null;
      return Math.hypot(enemy.x - from.x, enemy.y - from.y) > range ? null : enemy;
    },
    shoot: () => {},
    zone: () => {},
    summon: () => {},
    summonRoom: () => 99,
    summonSeek: 10000,
    hasTakenDamage: hits,
    grantGold: () => {},
    lastKills: () => 0,
    heroSpeed: () => 0,
    rng: () => 0.5,
  };
}

describe('stance trait tuning (U5/KTD6)', () => {
  it('checked-in data reproduces the pre-U5 literals', () => {
    const precision = CHARACTERS.find(c => c.id === 'sword-precision');
    const barrage = CHARACTERS.find(c => c.id === 'sword-barrage');
    expect(precision?.traitTuning?.zhuifeng).toEqual(LEGACY_ZHUI_FENG);
    expect(barrage?.traitTuning?.lianshe).toEqual(LEGACY_LIAN_SHE);
  });

  it('追锋 reads threatKinds and threatBonus from the injected tuning', () => {
    const pref = zhuiFengPref({ threatBonus: -10, threatKinds: ['ranged'] });
    expect(pref({ x: 0, y: 0, kind: 'ranged' }, 5)).toBe(-5);
    expect(pref({ x: 0, y: 0, kind: 'elite' }, 5)).toBe(5);
    // The shipped tuning still puts boss/elite/ranged ahead at any distance.
    const shipped = zhuiFengPref(LEGACY_ZHUI_FENG);
    expect(shipped({ x: 0, y: 0, kind: 'boss' }, 400)).toBeLessThan(shipped({ x: 0, y: 0, kind: 'normal' }, 1));
  });

  it('连射 reads streak and extraShots from the injected tuning', () => {
    const card = allCards().find(c => c.id === 'w_volley')!;
    const shots: Shot[] = [];
    const world: CardWorld = { ...makeWorld({ x: 120, y: 0 }), shoot: s => shots.push(s) };
    const state = { card, level: 0, source: 0, wait: 0 };
    const wrapped = lianSheTrait(projectile(), { streak: 2, extraShots: 2 });
    let fires = 0;
    for (let i = 0; i < 10000 && fires < 3; i++) {
      const before = state.wait;
      wrapped(state, card.levels[0]!, world, 1 / 60);
      if (state.wait > before) fires++;
    }
    // Fires 1 and 2 are single shots; the third (after two in a row) gets +2 → 1+1+3.
    expect(shots).toHaveLength(5);
  });

  it('buildTrait fails loudly when a character omits its tuning', () => {
    expect(() => buildTrait('zhuifeng', {})).toThrow(/zhuifeng/);
    expect(() => buildTrait('lianshe', {})).toThrow(/lianshe/);
  });

  it('buildTrait wraps the starting weapon with the shipped tuning', () => {
    const card = allCards().find(c => c.id === 'w_volley')!;
    const shots: Shot[] = [];
    const behaviour = buildTrait('lianshe', { lianshe: LEGACY_LIAN_SHE });
    const world: CardWorld = { ...makeWorld({ x: 120, y: 0 }), shoot: s => shots.push(s) };
    const state = { card, level: 0, source: 0, wait: 0 };
    for (let i = 0; i < 600; i++) behaviour(state, card.levels[0]!, world, 1 / 60);
    expect(shots.length).toBeGreaterThan(0);
  });
});
