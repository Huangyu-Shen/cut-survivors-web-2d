import { describe, expect, it } from 'vitest';
import { createRun, type Run } from '../../../src/game/world/run';
import { buildCardStates } from '../../../src/game/cards';
import { cutCandidate, finishChoice, pasteAffix, pasteTargets, undoPaste } from '../../../src/game/cut/cut';
import { EVT_PASTE } from '../../../src/game';
import { AFFIXES, CUT_TUNING, LAYERS, XP_CURVE, allCards, characterById, type Card } from '../../../src/content';

const BOOK = allCards();
const card = (id: string): Card => BOOK.find(c => c.id === id)!;
const affix = (id: string) => AFFIXES.find(a => a.id === id)!;

/** A run holding `held` cards, with the real affix table and cut rules. */
function runHolding(...held: string[]): Run {
  const run = createRun({ character: characterById('sword-precision'), layers: LAYERS, seed: 42, xpCurve: XP_CURVE, cutTuning: CUT_TUNING, affixes: AFFIXES, cards: BOOK });
  run.cards.owned = held;
  run.cardStates = buildCardStates(held, BOOK);
  return run;
}
const affixIds = (run: Run, id: string): string[] => (run.cardStates.find(s => s.card.id === id)!.affixes ?? []).map(a => a.id);

describe('cutting a candidate', () => {
  it('offers the two affixes of the cut card and takes it out of the pool', () => {
    const run = runHolding('w_volley');
    const cut = cutCandidate(run, card('w_fireball'));
    expect(cut).toEqual({ offered: [affix('a_hitburst'), affix('a_trail')] });
    expect(run.cards.sealed).toEqual(['w_fireball']);
    expect(run.gold).toBe(0);
  });

  it('refuses a second cut in the same choice and allows one in the next', () => {
    const run = runHolding('w_volley');
    cutCandidate(run, card('w_fireball'));
    expect(cutCandidate(run, card('w_firepool'))).toBe('once');
    finishChoice(run);
    expect(cutCandidate(run, card('w_firepool'))).not.toBe('once');
  });

  it('refuses a card the player already holds and a card already cut', () => {
    const run = runHolding('w_volley');
    expect(cutCandidate(run, card('w_volley'))).toBe('held');
    cutCandidate(run, card('w_fireball'));
    finishChoice(run);
    expect(cutCandidate(run, card('w_fireball'))).toBe('sealed');
  });

  it('writes exactly one history line, with the affix and target once they are chosen', () => {
    const run = runHolding('w_volley');
    cutCandidate(run, card('w_fireball'));
    expect(run.telemetry.cutsHistory).toHaveLength(1);
    expect(run.telemetry.cutsHistory[0]).toMatchObject({ cardId: 'w_fireball' });
    expect(run.telemetry.cutsHistory[0]!.affixId).toBeUndefined();
    pasteAffix(run, 'a_hitburst', 'w_volley');
    expect(run.telemetry.cutsHistory).toHaveLength(1);
    expect(run.telemetry.cutsHistory[0]).toMatchObject({ affixId: 'a_hitburst', targetId: 'w_volley' });
  });
});

describe('pasting an affix', () => {
  it('lists only cards the affix fits', () => {
    const run = runHolding('w_volley', 'w_firepool', 'w_sweep');
    expect(pasteTargets(run, affix('a_bounce')).map(t => t.cardId)).toEqual(['w_volley']);
    expect(pasteTargets(run, affix('a_slow')).map(t => t.cardId)).toEqual(['w_volley', 'w_firepool']);
  });

  it('puts the affix on a card with a free slot and leaves the card data alone', () => {
    const run = runHolding('w_volley');
    const rows = JSON.stringify(run.cardStates[0]!.card);
    cutCandidate(run, card('w_fireball'));
    expect(pasteAffix(run, 'a_hitburst', 'w_volley')).toBeNull();
    expect(affixIds(run, 'w_volley')).toEqual(['a_hitburst']);
    expect(JSON.stringify(run.cardStates[0]!.card)).toBe(rows);
  });

  it('refuses an affix that does not fit the card', () => {
    const run = runHolding('w_firepool');
    cutCandidate(run, card('w_frenzy'));
    expect(pasteAffix(run, 'a_bounce', 'w_firepool')).toBe('incompatible');
  });

  it('asks which affix to push off when both slots are full, and keeps the pushed one as a scrap', () => {
    const run = runHolding('w_volley');
    for (const [cut, pick] of [['w_fireball', 'a_hitburst'], ['w_piercethrow', 'a_pierce']] as const) {
      cutCandidate(run, card(cut));
      pasteAffix(run, pick, 'w_volley');
      finishChoice(run);
    }
    cutCandidate(run, card('w_homing'));
    expect(pasteAffix(run, 'a_homing', 'w_volley')).toBe('needs_replace');
    expect(pasteAffix(run, 'a_homing', 'w_volley', 'a_pierce')).toBeNull();
    expect(affixIds(run, 'w_volley')).toEqual(['a_hitburst', 'a_homing']);
    expect(run.scraps.map(a => a.id)).toEqual(['a_pierce']);
  });

  it('treats a card with a free slot but a clashing category or exclusion as needing a replacement', () => {
    const offeredBy = (id: string, run: Run): Card => BOOK.find(c => c.affixes.includes(id) && !run.cards.sealed.includes(c.id) && !run.cards.owned.includes(c.id))!;
    // Same category: a path affix is already worn, a second path affix has a free slot but still clashes.
    const run = runHolding('w_volley');
    cutCandidate(run, offeredBy('a_pierce', run));
    pasteAffix(run, 'a_pierce', 'w_volley');
    finishChoice(run);
    cutCandidate(run, offeredBy('a_bounce', run));
    const target = pasteTargets(run, affix('a_bounce'), CUT_TUNING.affixSlots).find(t => t.cardId === 'w_volley');
    expect(target?.replaceable.map(a => a.id)).toEqual(['a_pierce']);
    expect(pasteAffix(run, 'a_bounce', 'w_volley')).toBe('needs_replace');
    // Exclusion: split cannot sit with boomerang even in another category.
    const run2 = runHolding('w_volley');
    cutCandidate(run2, offeredBy('a_boomerang', run2));
    pasteAffix(run2, 'a_boomerang', 'w_volley');
    finishChoice(run2);
    cutCandidate(run2, offeredBy('a_split', run2));
    expect(pasteAffix(run2, 'a_split', 'w_volley')).toBe('needs_replace');
  });

  it('refuses a paste with no cut, an affix that was not offered, or an unheld card', () => {
    const run = runHolding('w_volley');
    expect(pasteAffix(run, 'a_pierce', 'w_volley')).toBe('no_cut');
    cutCandidate(run, card('w_fireball'));
    expect(pasteAffix(run, 'a_pierce', 'w_volley')).toBe('not_offered');
    expect(pasteAffix(run, 'a_hitburst', 'w_firepool')).toBe('no_card');
  });

  it('refuses to cut a card during a boss fight', () => {
    const run = runHolding('w_volley');
    run.phase = 'boss';
    expect(cutCandidate(run, card('w_fireball'))).toBe('boss');
    expect(run.cards.sealed).toEqual([]);
  });

  it('keeps at most two scraps and drops the oldest', () => {
    const run = runHolding('w_volley');
    cutCandidate(run, card('w_fireball'));
    pasteAffix(run, 'a_hitburst', 'w_volley');
    finishChoice(run);
    cutCandidate(run, card('w_piercethrow'));
    pasteAffix(run, 'a_pierce', 'w_volley');
    finishChoice(run);
    // Three pushes in a row: hitburst, homing, then pierce.
    for (const [cut, pick, push] of [['w_homing', 'a_homing', 'a_hitburst'], ['w_lightbeam', 'a_wide', 'a_homing'], ['w_backhammer', 'a_knockback', 'a_pierce']] as const) {
      cutCandidate(run, card(cut));
      expect(pasteAffix(run, pick, 'w_volley', push)).toBeNull();
      finishChoice(run);
    }
    expect(run.scraps.map(a => a.id)).toEqual(['a_homing', 'a_pierce']);
  });

  it('offers a scrap at the next cut, and pasting it uses it up', () => {
    const run = runHolding('w_volley', 'w_firepool');
    for (const [cut, pick] of [['w_fireball', 'a_hitburst'], ['w_piercethrow', 'a_pierce']] as const) {
      cutCandidate(run, card(cut));
      pasteAffix(run, pick, 'w_volley');
      finishChoice(run);
    }
    cutCandidate(run, card('w_homing'));
    pasteAffix(run, 'a_homing', 'w_volley', 'a_pierce');
    finishChoice(run);
    const cut = cutCandidate(run, card('w_lightbeam'));
    expect(cut).toEqual({ offered: [affix('a_wide'), affix('a_slow'), affix('a_pierce')] });
    expect(pasteAffix(run, 'a_pierce', 'w_volley', 'a_homing')).toBeNull();
    expect(run.scraps.map(a => a.id)).toEqual(['a_homing']);
  });

  it('allows one paste per cut until it is undone', () => {
    const run = runHolding('w_volley', 'w_firepool');
    cutCandidate(run, card('w_icearray'));
    expect(pasteAffix(run, 'a_slow', 'w_firepool')).toBeNull();
    expect(pasteAffix(run, 'a_mark', 'w_firepool')).toBe('pasted');
  });
});

describe('the paste event', () => {
  const pastes = (run: Run): number[] => [...run.events.kind.slice(0, run.events.length)].flatMap((k, i) => (k === EVT_PASTE ? [run.events.value[i]!] : []));

  it('fires once per paste with the card index, and not on undo', () => {
    const run = runHolding('w_volley', 'w_homing');
    cutCandidate(run, card('w_fireball'));
    pasteAffix(run, 'a_hitburst', 'w_homing');
    expect(pastes(run)).toEqual([1]);
    undoPaste(run);
    expect(pastes(run)).toEqual([1]);
  });
});

describe('undoing a paste', () => {
  it('restores the card and scraps and keeps the cut and its single history line', () => {
    const run = runHolding('w_volley', 'w_firepool');
    cutCandidate(run, card('w_icearray'));
    pasteAffix(run, 'a_slow', 'w_firepool');
    expect(undoPaste(run)).toBe(true);
    expect(affixIds(run, 'w_firepool')).toEqual([]);
    expect(run.scraps).toEqual([]);
    expect(run.cards.sealed).toEqual(['w_icearray']);
    expect(pasteAffix(run, 'a_slow', 'w_firepool')).toBeNull();
    expect(run.telemetry.cutsHistory).toHaveLength(1);
    expect(run.telemetry.cutsHistory[0]).toMatchObject({ affixId: 'a_slow', targetId: 'w_firepool' });
  });

  it('puts a pushed-off affix back on the card and a used scrap back among the scraps', () => {
    const run = runHolding('w_volley');
    for (const [cut, pick] of [['w_fireball', 'a_hitburst'], ['w_piercethrow', 'a_pierce']] as const) {
      cutCandidate(run, card(cut));
      pasteAffix(run, pick, 'w_volley');
      finishChoice(run);
    }
    cutCandidate(run, card('w_homing'));
    pasteAffix(run, 'a_homing', 'w_volley', 'a_pierce');
    undoPaste(run);
    expect(affixIds(run, 'w_volley')).toEqual(['a_hitburst', 'a_pierce']);
    expect(run.scraps).toEqual([]);
  });

  it('has nothing to undo after the choice ends', () => {
    const run = runHolding('w_volley');
    cutCandidate(run, card('w_fireball'));
    pasteAffix(run, 'a_hitburst', 'w_volley');
    finishChoice(run);
    expect(undoPaste(run)).toBe(false);
    expect(affixIds(run, 'w_volley')).toEqual(['a_hitburst']);
  });
});
