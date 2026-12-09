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
  { id: 'p_revive', expected: c => [...column(c, 'reviveHpPercent', 100), ...column(c, 'reviveCount')] },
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
