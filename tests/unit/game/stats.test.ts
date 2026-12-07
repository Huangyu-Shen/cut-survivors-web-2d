import { describe, expect, it } from 'vitest';
import { compileStats, statsFromCharacter, type PlayerStats, type StatModifier } from '../../../src/game/player/stats';
import { cardBonuses, statModifiers } from '../../../src/game/cards/bonuses';
import { COMBAT_TUNING, type Character } from '../../../src/content';

/** 最小化测试用 Character，从 characters.json 已知姿态数值摘取。 */
const baseChar = (over: Partial<Character> = {}): Character => ({
  id: 'zhui-feng', character: 'sword', name: '追锋', shortName: '锋',
  school: 'precision', trait: 'zhuifeng', startingWeapon: 'tracking-blade',
  maxHp: 100, speed: 200, armor: 0,
  shape: 'star', lines: ['...'], tag: 'test',
  ...over,
});

const baseStats = (): PlayerStats => ({
  maxHp: 100, armor: 0, speed: 200,
  armorPenCap: 0, critChance: 0, critFactor: 1.5,
  maxShield: 0, takenModifier: 0, dodge: 0,
});

describe('statsFromCharacter', () => {
  it('从 Character 提取 hp/speed/armor，其余默认 0 或注入的 critFactor', () => {
    const s = statsFromCharacter(baseChar({ maxHp: 90, armor: 4, speed: 205 }), COMBAT_TUNING.critFactor);
    expect(s.maxHp).toBe(90);
    expect(s.armor).toBe(4);
    expect(s.speed).toBe(205);
    expect(s.armorPenCap).toBe(0);
    expect(s.critChance).toBe(0);
    expect(s.critFactor).toBe(1.5);
    expect(s.maxShield).toBe(0);
    expect(s.takenModifier).toBe(0);
    expect(s.dodge).toBe(0);
  });
});

describe('compileStats', () => {
  it('空 modifiers 原样返回 base，不修改传入对象', () => {
    const base = baseStats();
    const copy = { ...base };
    const result = compileStats(base, []);
    expect(result).toEqual(copy);
    expect(base).toEqual(copy); // 输入未变
  });

  it('单个 modifier 直接加到 base', () => {
    const mods: StatModifier[] = [{ maxHp: 25, armor: 3 }];
    const result = compileStats(baseStats(), mods);
    expect(result.maxHp).toBe(125);
    expect(result.armor).toBe(3);
    expect(result.speed).toBe(200);
  });

  it('多个 modifier 同字段线性叠加', () => {
    const mods: StatModifier[] = [{ maxHp: 10 }, { maxHp: 15 }, { armor: 2 }];
    const result = compileStats(baseStats(), mods);
    expect(result.maxHp).toBe(125);
    expect(result.armor).toBe(2);
  });

  it('armorPenCap 叠加后 cap 到 1', () => {
    const mods: StatModifier[] = [{ armorPenCap: 0.5 }, { armorPenCap: 0.6 }];
    expect(compileStats(baseStats(), mods).armorPenCap).toBe(1);
  });

  it('critChance 叠加后 cap 到 1', () => {
    const mods: StatModifier[] = [{ critChance: 0.4 }, { critChance: 0.7 }];
    expect(compileStats(baseStats(), mods).critChance).toBe(1);
  });

  it('dodge 叠加后 cap 到 1', () => {
    const mods: StatModifier[] = [{ dodge: 0.6 }, { dodge: 0.5 }];
    expect(compileStats(baseStats(), mods).dodge).toBe(1);
  });

  it('critFactor 直接累加，不 cap', () => {
    const mods: StatModifier[] = [{ critFactor: 0.3 }, { critFactor: 0.2 }];
    expect(compileStats(baseStats(), mods).critFactor).toBeCloseTo(2.0);
  });

  it('takenModifier 支持负数减伤', () => {
    const mods: StatModifier[] = [{ takenModifier: -0.2 }, { takenModifier: -0.1 }];
    expect(compileStats(baseStats(), mods).takenModifier).toBeCloseTo(-0.3);
  });

  it('modifiers 中未定义的字段不影响 base', () => {
    const mods: StatModifier[] = [{ maxHp: 10 }];
    const result = compileStats(baseStats(), mods);
    expect(result.armor).toBe(0);
    expect(result.critChance).toBe(0);
    expect(result.dodge).toBe(0);
  });
});

describe('statModifiers', () => {
  it('比例类按姿态基础换算，固定类直接相加', () => {
    const bonus = {
      ...cardBonuses([]),
      maxHpBonus: 0.15, armorBonus: 3, speedBonus: 0.1, maxShield: 30, dodgeBonus: 0.05,
    };
    const base = baseStats();
    const result = compileStats(base, statModifiers(bonus, base));
    expect(result.maxHp).toBeCloseTo(115);
    expect(result.armor).toBe(3);
    expect(result.speed).toBeCloseTo(220);
    expect(result.maxShield).toBe(30);
    expect(result.dodge).toBeCloseTo(0.05);
  });

  it('没有卡牌加成时保持姿态基础', () => {
    const base = baseStats();
    const result = compileStats(base, statModifiers(cardBonuses([]), base));
    expect(result).toEqual(base);
  });
});
