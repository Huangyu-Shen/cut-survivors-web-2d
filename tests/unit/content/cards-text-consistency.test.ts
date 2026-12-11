// B2 hard guard: a card's printed numbers must match the numbers its levels
// actually grant. Stale text is a balance lie, so it fails here, not in play.
import { describe, expect, it } from 'vitest';
import { allCards, type Card } from '../../../src/content';

const byId = new Map(allCards().map(entry => [entry.id, entry]));

function card(id: string): Card {
  const found = byId.get(id);
  if (!found) throw new Error(`data is missing card "${id}"`);
  return found;
}

/** Every number a player can read in a card's text, in reading order. */
function printed(text: string): number[] {
  return [...text.matchAll(/\d+(?:\.\d+)?/g)].map(match => Number(match[0]));
}

/** One stat across all five levels, optionally shown as a percentage. */
function column(target: Card, key: string, scale = 1): number[] {
  return target.levels.map(level => {
    const value = level[key];
    if (typeof value !== 'number') throw new Error(`${target.id}: levels[].${key} is missing`);
    return Number((value * scale).toFixed(4));
  });
}

interface TextCase {
  id: string;
  expected: (target: Card) => number[];
}

const CASES: TextCase[] = [
  {
    id: 'e_gamble',
    expected: c => [
      ...column(c, 'killInterval'),
      ...c.levels.flatMap(level => [level.minGold!, level.maxGold!]),
    ],
  },
  { id: 'e_idle', expected: c => column(c, 'goldPerSec') },
  { id: 'e_roam', expected: c => column(c, 'goldPerSec') },
  {
    id: 'e_debtblade',
    expected: c => [
      c.levels[0]!.damage!, c.levels[c.levels.length - 1]!.damage!,
      ...column(c, 'goldPercentDamage', 100), ...column(c, 'goldCost'),
    ],
  },
  { id: 'p_chest', expected: c => [...column(c, 'goldInterval'), ...column(c, 'goldAmount')] },
  { id: 'p_duration', expected: c => column(c, 'durationBonus', 100) },
  { id: 'p_slowaura', expected: c => column(c, 'slowAmount', 100) },
  { id: 'p_focus', expected: c => column(c, 'armorPenBonus', 100) },
  { id: 'p_area', expected: c => column(c, 'radiusBonus', 100) },
  { id: 'p_leftover', expected: c => [...column(c, 'enemiesPerSummon'), ...column(c, 'summonCount')] },
  { id: 'p_invuln', expected: c => [...column(c, 'invulnPeriod'), ...column(c, 'invulnDuration')] },
  // 断言按 KTD6 改写：复活各级满血 + 复活后无敌秒数，文字改为无敌秒数与次数两列。
  { id: 'p_revive', expected: c => [...column(c, 'reviveInvulnSeconds'), ...column(c, 'reviveCount')] },
  { id: 'w_piercethrow', expected: c => column(c, 'armorPen', 100) },
];

describe('card text matches its levels', () => {
  for (const { id, expected } of CASES) {
    it(`${id} prints exactly the numbers in levels`, () => {
      const target = card(id);
      expect(target.levels, `${id} must keep five levels`).toHaveLength(5);
      expect(printed(target.text), `${id}: ${target.text}`).toEqual(expected(target));
    });
  }
});

// 守卫测试（R16）：任意卡相邻两级的数据行必须有差别——不再有“数值不变”的升级。
describe('every card level is a real upgrade', () => {
  it('任意卡相邻两级数据不完全相同', () => {
    for (const target of byId.values()) {
      for (let i = 1; i < target.levels.length; i++) {
        const prev = target.levels[i - 1]!;
        const next = target.levels[i]!;
        const differs = Object.keys({ ...prev, ...next }).some(key => prev[key] !== next[key]);
        expect(differs, `${target.id}: levels[${i - 1}] 与 levels[${i}] 数据完全相同`).toBe(true);
      }
    }
  });
});
