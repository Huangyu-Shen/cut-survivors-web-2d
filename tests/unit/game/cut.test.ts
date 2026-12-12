import { describe, expect, it } from 'vitest';
import { createRun, type Run } from '../../../src/game/world/run';
import {
  sealOwnedCard, sealUnownedCard, remainingCuts, canSealDuringBoss,
  alreadySealed, prototypeAttenuation, bossCutMoves, eliteCutMoves,
} from '../../../src/game/cut/cut';
import { cutMoves } from '../../../src/game/boss/cutmoves';
import { CUT_MOVES, CUT_TUNING,  characterById, LAYERS, XP_CURVE } from '../../../src/content';
import { legacyCards } from '../../fixtures/legacy-cards';

function makeRun(): Run {
  return createRun({
    character: characterById('sword-precision'),
    layers: LAYERS,
    seed: 42,
    xpCurve: XP_CURVE,
    cutTuning: CUT_TUNING,
  });
}

const BOOK = legacyCards();

describe('U7 AE2: basic sealing rules', () => {
  it('seal owned card -> moves to sealed, zero gold', () => {
    const run = makeRun();
    run.cards.owned = ['w_volley'];
    sealOwnedCard(run, 'w_volley');
    expect(run.cards.owned).toEqual([]);
    expect(run.cards.sealed).toContain('w_volley');
    expect(run.gold).toBe(0);
  });

  it('seal unowned card -> real gold', () => {
    const run = makeRun();
    const card = BOOK.find(c => c.id === 'w_volley')!;
    const r = sealUnownedCard(run, card);
    expect(r.gold).toBe(CUT_TUNING.unownedGold);
    expect(run.gold).toBe(CUT_TUNING.unownedGold);
    expect(run.cards.sealed).toContain('w_volley');
  });

  it('cannot seal twice', () => {
    const run = makeRun();
    const card = BOOK.find(c => c.id === 'w_volley')!;
    sealUnownedCard(run, card);
    expect(alreadySealed(run, 'w_volley')).toBe(true);
  });

  it('BOSS phase blocks sealing', () => {
    const run = makeRun();
    run.phase = 'boss';
    expect(canSealDuringBoss(run)).toBe(false);
    run.phase = 'field';
    expect(canSealDuringBoss(run)).toBe(true);
  });

  it('cuts per layer [3, 2, 1]', () => {
    expect(CUT_TUNING.cutsPerLayer).toEqual([3, 2, 1]);
  });

  it('remaining cuts decrement across seals', () => {
    const run = makeRun(); // layerIndex=0 → 3 cuts
    expect(remainingCuts(run)).toBe(3);
    run.cards.sealed.push('a');
    expect(remainingCuts(run)).toBe(2);
    run.cards.sealed.push('b', 'c');
    expect(remainingCuts(run)).toBe(0);
  });
});

describe('U7 AE2: prototype attenuation', () => {
  it('first occurrence -> 1.0', () => expect(prototypeAttenuation(0)).toBeCloseTo(1.0, 3));
  it('second -> 0.6', () => expect(prototypeAttenuation(1)).toBeCloseTo(0.6, 3));
  it('third -> 0.36', () => expect(prototypeAttenuation(2)).toBeCloseTo(0.36, 3));
  it('floors at 0.15 (fifth = 0.6^5 -> 0.07776 -> clamp)', () => {
    expect(prototypeAttenuation(4)).toBeCloseTo(0.15, 3);
  });
});

describe('BOSS / elite move sets', () => {
  it('BOSS absorbs up to maxCutsInBoss (6)', () => {
    const run = makeRun();
    run.cards.sealed = Array.from({ length: 7 }, (_, i) => `fake_${i}`);
    expect(bossCutMoves(run).length).toBe(CUT_TUNING.maxCutsInBoss);
  });

  it('elite absorbs most recent 2', () => {
    const run = makeRun();
    run.cards.sealed = ['a', 'b', 'c', 'd', 'e'];
    expect(eliteCutMoves(run)).toEqual(['d', 'e']);
  });

  it('elite × 0.3 scale from CUT_TUNING', () => {
    expect(CUT_TUNING.eliteMoveScale).toBeCloseTo(0.3, 3);
  });
});

describe('canonical cutMoves', () => {
  it('no seals -> empty set (BOSS only uses exclusive moves)', () => {
    expect(cutMoves([], BOOK, CUT_MOVES)).toEqual([]);
  });

  it('2 same-prototype cards -> attenuates damage', () => {
    const moves = cutMoves(['w_volley', 'w_nway'], BOOK, CUT_MOVES);
    expect(moves.length).toBe(2);
    const rawNway = BOOK.find(c => c.id === 'w_nway')!.boss.params.damage!;
    expect(moves[1]!.damage).toBeCloseTo(rawNway * CUT_MOVES.decay);
  });
});
