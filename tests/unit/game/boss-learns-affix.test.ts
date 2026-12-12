// The BOSS and elites learn the affixes the player takes, not the cards that were cut.
import { describe, expect, it } from 'vitest';
import { AFFIXES, BOSSES, CHARACTERS, CUT_MOVES, CUT_TUNING, ENEMIES, LAYERS, XP_CURVE, BULLETS, LOOT, allCards } from '../../../src/content';
import { bossEnemy, createRun, enterPortal, stepRun, type Run } from '../../../src/game';
import { buildCardStates } from '../../../src/game/cards';
import { cutCandidate, finishChoice, pasteAffix, undoPaste, bossCutMoves, eliteCutMoves } from '../../../src/game/cut/cut';
import { cutMoves } from '../../../src/game/boss/cutmoves';

const BOOK = allCards();
const def = BOSSES[0]!;
const offers = (affixId: string, run: Run) => BOOK.find(c => c.affixes.includes(affixId) && !run.cards.sealed.includes(c.id) && !run.cards.owned.includes(c.id))!;

function runWith(...held: string[]): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 3, xpCurve: XP_CURVE, cards: BOOK, enemies: ENEMIES,
    bullets: BULLETS, loot: LOOT, bossDefs: BOSSES, cutMoves: CUT_MOVES, cutTuning: CUT_TUNING, affixes: AFFIXES,
  });
  run.cards.owned = held;
  run.cardStates = buildCardStates(held, BOOK);
  return run;
}

/** Cuts the card that offers `affixId` and pastes that affix on `target`. */
function take(run: Run, affixId: string, target: string): void {
  expect(cutCandidate(run, offers(affixId, run))).toHaveProperty('offered');
  expect(pasteAffix(run, affixId, target)).toBeNull();
  finishChoice(run);
}

describe('what the BOSS learns', () => {
  it('learns the affix that was taken and nothing else the cut card offered', () => {
    const run = runWith('w_volley');
    take(run, 'a_split', 'w_volley');
    const learned = cutMoves(bossCutMoves(run), run.affixTable, CUT_MOVES);
    expect(learned.map(m => m.cast.cardId)).toEqual(['a_split']);
    expect(learned[0]!.cast.action).toMatchObject({ kind: 'projectile' });
    expect((learned[0]!.cast.action as { count: number }).count).toBeGreaterThan(1);
  });

  it('learns nothing from a cut whose affix was never pasted', () => {
    const run = runWith('w_volley');
    cutCandidate(run, offers('a_split', run));
    finishChoice(run);
    expect(bossCutMoves(run)).toEqual([]);
  });

  it('learns an affix once even when it is taken from two cards', () => {
    const run = runWith('w_volley', 'w_firepool');
    // a_slow is offered by several cards, and fits both held cards.
    take(run, 'a_slow', 'w_volley');
    expect(cutCandidate(run, offers('a_slow', run))).toHaveProperty('offered');
    expect(pasteAffix(run, 'a_slow', 'w_firepool')).toBeNull();
    finishChoice(run);
    expect(bossCutMoves(run)).toEqual(['a_slow']);
  });

  it('forgets a paste that is undone', () => {
    const run = runWith('w_volley');
    cutCandidate(run, offers('a_split', run));
    pasteAffix(run, 'a_split', 'w_volley');
    expect(run.taken).toHaveLength(1);
    undoPaste(run);
    expect(bossCutMoves(run)).toEqual([]);
  });

  it('puts the BOSS fight track in the real fight', () => {
    const run = runWith('w_volley');
    take(run, 'a_split', 'w_volley');
    run.clock.elapsed = def.portal.appearAt;
    const tick = () => { run.enemies.enemies = run.enemies.enemies.filter(e => e.boss); stepRun(run, { vx: 0, vy: 0 }, 1 / 60); };
    tick();
    run.player.x = run.boss.portal!.x; run.player.y = run.boss.portal!.y;
    tick();
    enterPortal(run);
    expect(bossEnemy(run)).toBeDefined();
    expect(run.boss.tracks.cut.moves.map(m => m.id)).toEqual(['cut:a_split']);
  });

  it('weakens a second affix of the same behaviour but not below the floor', () => {
    const [first, second] = cutMoves(['a_split', 'a_bounce'], AFFIXES, CUT_MOVES);
    expect(first!.cast.weaken).toBe(1);
    expect(second!.cast.weaken).toBeLessThan(1);
    expect(second!.cast.weaken).toBeGreaterThanOrEqual(CUT_MOVES.decayFloor);
  });

  it('gives an elite only the most recently taken affixes', () => {
    const run = runWith('w_volley', 'w_homing');
    take(run, 'a_pierce', 'w_volley');
    take(run, 'a_wide', 'w_volley');
    take(run, 'a_armorbreak', 'w_homing');
    expect(eliteCutMoves(run)).toEqual(['a_pierce', 'a_wide', 'a_armorbreak'].slice(-CUT_TUNING.eliteRecent));
    expect(bossCutMoves(run)).toEqual(['a_pierce', 'a_wide', 'a_armorbreak']);
  });
});
