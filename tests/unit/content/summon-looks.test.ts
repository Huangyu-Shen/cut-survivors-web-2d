// Area D plan U9: the summon look table fails loudly on a bad key and covers exactly the summon cards.
import { describe, expect, it } from 'vitest';
import looks from '../../../data/summon_looks.json';
import { PALETTE, SUMMON_LOOKS, allCards, readSummonLooks } from '../../../src/content';
import { FIGURES, composeFigure } from '../../../src/render/summons/figures';

const copy = (): Record<string, any> => JSON.parse(JSON.stringify(looks));
const cards = allCards().filter(c => c.template === 'summon');
const INK = PALETTE.ink!;

describe('summon looks reader', () => {
  it('reads the shipped table as written', () => {
    const read = readSummonLooks(looks);
    expect(read.states).toEqual(looks.states);
    expect(Object.keys(read.figures).sort()).toEqual(Object.keys(looks.figures).sort());
    // The enemy camp is the dark silhouette family (plan U10): never the player papers.
    expect(SUMMON_LOOKS.camps.enemy.body).toBe('ink-violet');
    for (const colour of Object.values(SUMMON_LOOKS.camps.enemy)) {
      expect(['ink-violet', 'charcoal', 'ink', 'magenta']).toContain(colour);
    }
    // The friendly camp and the gold papers are untouched.
    expect(SUMMON_LOOKS.camps.ally).toEqual({ body: 'sage', trim: 'card', shade: 'mid', mark: 'ink' });
  });

  it('covers exactly the summon cards, in the table and in the figure registry', () => {
    const ids = cards.map(c => c.id).sort();
    expect(ids).toHaveLength(5);
    // Figures of cards that left the deck stay: a BOSS attachment (the turret) still wears one.
    for (const id of ids) expect(Object.keys(SUMMON_LOOKS.figures), id).toContain(id);
    for (const id of ids) expect(Object.keys(FIGURES), id).toContain(id);
    expect(Object.keys(FIGURES).sort()).toEqual(Object.keys(SUMMON_LOOKS.figures).sort());
  });

  it('gives an enemy variant to exactly the cards a BOSS cuts into summons', () => {
    const cut = cards.filter(c => c.boss.prototype === 'summon').map(c => c.id).sort();
    expect(cut).toHaveLength(1);
    const hostile = Object.entries(FIGURES).filter(([, f]) => f.hostile).map(([id]) => id);
    for (const id of cut) expect(hostile, id).toContain(id);
  });

  it.each([
    ['figures', null], ['camps', undefined], ['states', 3],
  ])('rejects a missing %s table', (name, value) => {
    const raw = copy();
    raw[name as string] = value;
    expect(() => readSummonLooks(raw)).toThrow(name as string);
  });

  it('rejects a colour that is not in the palette, anywhere', () => {
    const edits: ((r: any) => void)[] = [
      r => { r.camps.ally.body = 'teal'; }, r => { r.camps.enemy.accent = 'pink'; }, r => { r.figures.s_duck.accent = 'lime'; },
    ];
    for (const edit of edits) {
      const raw = copy();
      edit(raw);
      expect(() => readSummonLooks(raw)).toThrow('palette');
    }
  });

  it('rejects a missing or out-of-range number', () => {
    const edits: ((r: any) => void)[] = [
      r => { delete r.states.kick_seconds; }, r => { r.states.unit = 0; }, r => { r.states.windup_share = 1.5; },
      r => { r.states.max_heads = 2; }, r => { r.states.default_heads = 2.5; }, r => { r.figures.s_bull.scale = 0; },
      r => { r.figures.s_bull.scale = 4; }, r => { r.states.bob_hz = -1; },
    ];
    for (const edit of edits) {
      const raw = copy();
      edit(raw);
      expect(() => readSummonLooks(raw)).toThrow('summon looks');
    }
  });

  it('keeps every figure colour inside the palette and the enemy papers apart from ours', () => {
    const palette = new Set(Object.values(PALETTE));
    for (const id of Object.keys(FIGURES)) {
      const ally = new Set(composeFigure(id, 'ally').map(p => p.color)), enemy = new Set(composeFigure(id, 'enemy').map(p => p.color));
      for (const colour of [...ally, ...enemy]) expect(palette.has(colour)).toBe(true);
      for (const colour of enemy) if (colour !== INK) expect(ally.has(colour), `${id} ${colour}`).toBe(false);
    }
  });
});
