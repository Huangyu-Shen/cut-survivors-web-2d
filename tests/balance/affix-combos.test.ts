// Affix combination balance (plan U8). Every attack card is paired with every legal pair of
// affixes and played in a fixed single-target window and a crowd window. A combo's power is
// the card's own damage in the better window, and its gain is that power over the bare card's.
// A combo is over the line when its power is above 1.5 times the median power of all combos
// and its gain is above 1.5 times the median gain: a strong card alone, or a weak card that
// doubles, is not a broken pair. The script reports what it saw and the combos that
// stand above the line; the verdict is the test's assertion, never the script's own.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AFFIXES, allCards, type Affix, type Card } from '../../src/content';
import { attachRefusal } from '../../src/game/cards/affixes';
import { comboDamage } from './probe';

/** A combo is over the line when its gain beats the median gain by this factor. */
export const COMBO_LINE = 1.5;
/** The level every carrier is probed at. */
const LEVEL = 3;
const SCENES = ['single', 'crowd'] as const;
const OUT = resolve(__dirname, '../../production/qa/evidence/balance');

interface ComboRow { card: string; affixes: [string, string]; /** Damage in the best of the windows. */ power: number; /** The same, as a multiple of the bare card. */ gain: number }

/** Every legal pair of affixes on `card`, in table order. */
export function legalPairs(card: Card, table: readonly Affix[]): [Affix, Affix][] {
  const pairs: [Affix, Affix][] = [];
  for (let i = 0; i < table.length; i++) {
    if (attachRefusal(card, [], table[i]!)) continue;
    for (let j = i + 1; j < table.length; j++) {
      if (!attachRefusal(card, [table[i]!], table[j]!)) pairs.push([table[i]!, table[j]!]);
    }
  }
  return pairs;
}

const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
};

function measure(): ComboRow[] {
  const rows: ComboRow[] = [];
  for (const card of allCards().filter(c => c.slot === 'attack')) {
    const bare = SCENES.map(scene => comboDamage(card, LEVEL, [], scene));
    for (const [a, b] of legalPairs(card, AFFIXES)) {
      const damage = SCENES.map(scene => comboDamage(card, LEVEL, [a, b], scene));
      rows.push({ card: card.id, affixes: [a.id, b.id], power: Math.max(...damage), gain: Math.max(...damage.map((d, i) => bare[i]! > 0 ? d / bare[i]! : 1)) });
    }
  }
  return rows;
}

describe('affix combinations', () => {
  const rows = measure();
  const line = median(rows.map(r => r.power)) * COMBO_LINE;
  const gainLine = median(rows.map(r => r.gain)) * COMBO_LINE;
  // Over the line means strong in absolute terms AND strong because of the pair: a strong card
  // alone, or a weak card that doubles, is not a broken combination.
  const over = rows.filter(r => r.power > line && r.gain > gainLine).sort((x, y) => y.power - x.power);

  it('covers every legal pair on every attack card and no illegal one', () => {
    const expected = allCards().filter(c => c.slot === 'attack').reduce((n, c) => n + legalPairs(c, AFFIXES).length, 0);
    expect(rows).toHaveLength(expected);
    for (const row of rows) {
      const card = allCards().find(c => c.id === row.card)!;
      const [a, b] = row.affixes.map(id => AFFIXES.find(x => x.id === id)!) as [Affix, Affix];
      expect(attachRefusal(card, [a], b)).toBeNull();
    }
  });

  it('measures the same numbers twice', () => {
    const first = rows[0]!, card = allCards().find(c => c.id === first.card)!;
    const [a, b] = first.affixes.map(id => AFFIXES.find(x => x.id === id)!) as [Affix, Affix];
    const again = Math.max(...SCENES.map(scene => comboDamage(card, LEVEL, [a, b], scene) / comboDamage(card, LEVEL, [], scene)));
    expect(again).toBeCloseTo(first.gain, 9);
  });

  it('leaves no combination above the line', () => {
    mkdirSync(OUT, { recursive: true });
    writeFileSync(resolve(OUT, 'affix-combos.json'), `${JSON.stringify({ level: LEVEL, line, median: line / COMBO_LINE, gainLine, combos: rows.length, over, all: rows }, null, 2)}\n`);
    const text = over.slice(0, 20).map(r => `${r.card} + ${r.affixes.join(' + ')} = ${r.power.toFixed(0)} (x${r.gain.toFixed(2)} bare)`).join('\n');
    expect(over, `over x${COMBO_LINE} the median power (${(line / COMBO_LINE).toFixed(0)}):\n${text}`).toEqual([]);
  });
});
