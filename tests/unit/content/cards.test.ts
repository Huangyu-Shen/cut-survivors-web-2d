import { describe, expect, it } from 'vitest';
import { CHARACTERS, LAYERS, allCards, readCards, readCharacters, readLayers } from '../../../src/content';
import file from '../../../data/cards_precision.json';
import characterFile from '../../../data/characters.json';
import layerFile from '../../../data/layers.json';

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
  it('ships w_erase with five levels, each carrying its clearMax (plan U7)', () => {
    const erase = allCards().find(c => c.id === 'w_erase');
    expect(erase).toBeDefined();
    expect(erase!.school).toBe('element');
    expect(erase!.family).toBe('control');
    expect(erase!.levels).toHaveLength(5);
    expect(erase!.levels.map(r => r.clearMax)).toEqual([12, 16, 20, 28, 40]);
  });
});

describe('character and layer files', () => {
  it('ships exactly the two stances and three ordered floors', () => {
    expect(CHARACTERS.map(c => c.id)).toEqual(['sword-precision', 'sword-barrage']);
    expect(LAYERS.map(l => l.index)).toEqual([1, 2, 3]);
    expect(LAYERS[0]!.name).toContain('寒渊外廓');
  });

  it('rejects impossible stance values and wrong floor order', () => {
    const characterCopy = structuredClone(characterFile);
    characterCopy.characters[0]!.maxHp = 0;
    expect(() => readCharacters(characterCopy)).toThrow('sword-precision: maxHp');
    const layerCopy = structuredClone(layerFile);
    layerCopy.layers[1]!.index = 3;
    expect(() => readLayers(layerCopy)).toThrow('rift-core: layer index must be 2');
  });

  it('requires a known trait on every stance and names the bad one (plan U6)', () => {
    expect(CHARACTERS.map(c => c.trait)).toEqual(['zhuifeng', 'lianshe']);
    const missing = structuredClone(characterFile) as { characters: Record<string, unknown>[] };
    delete missing.characters[0]!.trait;
    expect(() => readCharacters(missing)).toThrow('sword-precision: trait');
    const wrong = structuredClone(characterFile) as { characters: Record<string, unknown>[] };
    wrong.characters[1]!.trait = 'teleport';
    expect(() => readCharacters(wrong)).toThrow('sword-barrage: trait');
  });
});
