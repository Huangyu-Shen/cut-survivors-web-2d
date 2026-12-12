// The cut-collage deck: four streams of six attack cards, four support cards, each attack
// card carrying exactly two affixes, and no two cards that play the same.
import { describe, expect, it } from 'vitest';
import { AFFIXES, AFFIXES_PER_CARD, CHARACTERS, ROSTER, SCHOOLS, allCards } from '../../../src/content';

const CARDS = allCards();
const STREAMS = ['shot', 'blast', 'orbit', 'summon'];

describe('the deck', () => {
  it('lists every roster card once and nothing else', () => {
    expect(CARDS.map(c => c.id).sort()).toEqual(ROSTER.map(c => c.id).sort());
    expect(SCHOOLS).toEqual([...STREAMS, 'functional']);
  });

  it('holds six attack cards per stream and four supports', () => {
    for (const stream of STREAMS) {
      expect(CARDS.filter(c => c.school === stream && c.slot === 'attack'), stream).toHaveLength(6);
    }
    expect(CARDS.filter(c => c.slot === 'support')).toHaveLength(4);
  });

  it('gives each attack card exactly two distinct affixes and supports none', () => {
    for (const card of CARDS) {
      if (card.slot === 'attack') {
        expect(card.affixes, card.id).toHaveLength(AFFIXES_PER_CARD);
        expect(new Set(card.affixes).size, card.id).toBe(AFFIXES_PER_CARD);
      } else expect(card.affixes, card.id).toEqual([]);
    }
  });

  it('lets every affix be pasted on at least two other cards of a fitting template', () => {
    for (const affix of AFFIXES) {
      const hosts = CARDS.filter(c => c.slot === 'attack' && affix.templates.includes(c.template) && !c.affixes.includes(affix.id));
      expect(hosts.length, affix.id).toBeGreaterThanOrEqual(2);
    }
  });

  it('never repeats a play: template plus affixes tells every attack card apart', () => {
    const seen = new Map<string, string>();
    for (const card of CARDS.filter(c => c.slot === 'attack')) {
      const print = `${card.template}|${[...card.affixes].sort().join('+')}`;
      expect(seen.get(print), `${card.id} plays like ${seen.get(print)}`).toBeUndefined();
      seen.set(print, card.id);
    }
  });

  it('starts both characters on a card that exists in the shot stream', () => {
    for (const hero of CHARACTERS) {
      const card = CARDS.find(c => c.id === hero.startingWeapon);
      expect(card, hero.id).toBeDefined();
      expect(card!.school, hero.id).toBe('shot');
      expect(card!.slot).toBe('attack');
    }
  });
});
