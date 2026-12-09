// U5 hard guard: the stance card's printed numbers cannot drift from the stats
// the run actually creates. A player reading "生命 200 · 移速 200" must get 200/200.
import { describe, expect, it } from 'vitest';
import { CHARACTERS, readCharacters } from '../../../src/content';

/** A minimal valid 追锋 row the negative cases can mutate. */
function row(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'test-stance', character: 'sword', name: '测试', shortName: '测',
    school: 'precision', trait: 'zhuifeng', startingWeapon: 'w_homing',
    maxHp: 100, speed: 100, armor: 0, shape: 'star',
    lines: ['生命 100 · 移速 100'], tag: '测试',
    traitTuning: { zhuifeng: { threatBonus: -500, threatKinds: ['elite', 'boss'] } },
    ...overrides,
  };
}

function rawWith(value: unknown): { characters: unknown[] } {
  return { characters: [value] };
}

describe('characters.json consistency', () => {
  for (const character of CHARACTERS) {
    it(`${character.id} prints its real HP and speed`, () => {
      const statLine = character.lines.find(line => line.includes('生命') || line.includes('移速'));
      expect(statLine, `${character.id} needs a 生命/移速 line`).toBeDefined();
      const match = /生命 (\d+) · 移速 (\d+)/.exec(statLine!);
      expect(match, `${character.id}: line must read "生命 <n> · 移速 <n>"`).not.toBeNull();
      expect(Number(match![1])).toBe(character.maxHp);
      expect(Number(match![2])).toBe(character.speed);
    });

    it(`${character.id} ships tuning for its trait`, () => {
      expect(character.traitTuning?.[character.trait], `${character.id}: traitTuning.${character.trait}`).toBeDefined();
    });
  }
});

describe('characters.json traitTuning is required (no silent legacy fallback)', () => {
  it('throws when traitTuning is missing', () => {
    const rest = row();
    delete rest.traitTuning;
    expect(() => readCharacters(rawWith(rest))).toThrow(/traitTuning is required/);
  });

  it('throws when the stance trait entry is missing', () => {
    expect(() => readCharacters(rawWith(row({ traitTuning: {} })))).toThrow(/traitTuning\.zhuifeng is required/);
    expect(() => readCharacters(rawWith(row({ trait: 'lianshe', traitTuning: {} })))).toThrow(/traitTuning\.lianshe is required/);
  });

  it('throws on malformed fields instead of falling back', () => {
    expect(() => readCharacters(rawWith(row({ traitTuning: { zhuifeng: { threatBonus: '-500', threatKinds: ['boss'] } } }))))
      .toThrow(/threatBonus must be a number/);
    expect(() => readCharacters(rawWith(row({ traitTuning: { zhuifeng: { threatBonus: -5, threatKinds: [] } } }))))
      .toThrow(/threatKinds must be a non-empty string list/);
    expect(() => readCharacters(rawWith(row({
      trait: 'lianshe', traitTuning: { lianshe: { streak: 3 } },
    })))).toThrow(/extraShots must be 0 or above|extraShots must be a number/);
  });
});
