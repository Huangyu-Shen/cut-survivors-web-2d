import { describe, expect, it } from 'vitest';
import { readCards } from '../../../src/content';
import file from '../../../data/cards_precision.json';

const broken = (change: (card: Record<string, any>) => void) => {
  const copy = structuredClone(file) as { cards: Record<string, any>[] };
  change(copy.cards[0]!);
  return () => readCards(copy);
};

describe('card files', () => {
  it('reads the shipped cards', () => {
    expect(readCards(file)[0]!.name).toBe('追踪剑');
  });
  it('names the card and the field that is wrong', () => {
    expect(broken(c => delete c.levels[0].damage)).toThrow('card w_homing: levels[0].damage is missing');
    expect(broken(c => { c.template = 'laser'; })).toThrow('card w_homing: template');
    expect(broken(c => delete c.boss)).toThrow('card w_homing: boss version is missing');
    expect(broken(c => { c.boss.params.warning = 0.3; })).toThrow('at least 0.6');
    expect(broken(c => { c.id = 'w_nothing'; })).toThrow('not in data/card_roster.json');
  });
});
