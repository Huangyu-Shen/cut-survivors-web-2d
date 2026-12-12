// Plan U4/KTD5: every offered card carries the lines its cut confirm shows.
// Owned cards must no longer promise gold; unowned cards must promise the
// real gold; fallback supplies can never be cut.
import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, DIFFICULTY, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING, DEBUFF_TUNING, ENEMIES,
  AFFIXES, LAYERS, LOOT, XP_CURVE, allCards,
} from '../../../src/content';
import { createRun, type Run } from '../../../src/game';
import { offerViews } from '../../../src/app/offers';

const CARDS = allCards();
const CARD = (id: string) => CARDS.find(card => card.id === id)!;

function arena(): Run {
  return createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 7, xpCurve: XP_CURVE, cards: CARDS, enemies: ENEMIES,
    bossDefs: BOSSES, bossScaling: BOSS_SCALING, difficulty: DIFFICULTY, bullets: BULLETS, combat: COMBAT_TUNING, loot: LOOT,
    cutMoves: CUT_MOVES, cutTuning: CUT_TUNING, affixes: AFFIXES, debuffTuning: DEBUFF_TUNING,
  });
}

const viewFor = (cardId: string, run: Run, isUpgrade = false) => offerViews([{ kind: 'card', card: CARD(cardId), isUpgrade }], run)[0]!;

describe('cut confirm lines (U4)', () => {
  it('an unowned cut says the card leaves the pool and names the affixes it gives', () => {
    const run = arena();
    const view = viewFor('w_fireball', run);
    expect(view.owned).toBe(false);
    expect(view.cuttable).toBe(true);
    expect(view.cutLines[0]).toBe('未持有 · 移出本局卡池，以后也拿不到它');
    expect(view.cutLines).toContain('得到「命中爆炸」：' + AFFIXES.find(a => a.id === 'a_hitburst')!.text);
    expect(view.gain).toBe('剪掉你得词条：命中爆炸、落地留痕');
    expect(view.cutLines.join(' ')).not.toMatch(/金币/);
  });

  it('warns when nothing held can take any of the affixes', () => {
    const run = arena();
    run.cardStates = [];
    expect(viewFor('w_fireball', run).cutLines).toContain('现在没有能贴的卡，词条会白白用不上');
  });

  it('a held card has no cut button and no confirm lines', () => {
    const run = arena();
    const view = viewFor('w_homing', run, true);
    expect(view.owned).toBe(true);
    expect(view.cuttable).toBe(false);
    expect(view.cutLines).toEqual([]);
  });

  it('fallback supplies cannot be cut and carry no confirm lines', () => {
    const run = arena();
    const [heal, gold] = offerViews([
      { kind: 'heal', amount: 12 }, { kind: 'gold', amount: 40 },
    ], run);
    for (const view of [heal!, gold!]) {
      expect(view.cuttable).toBe(false);
      expect(view.cutLines).toEqual([]);
    }
  });

  it('keeps the offer number labels in the authored damage/speed/range format', () => {
    const run = arena();
    const [from, to] = CARD('w_homing').levels;
    expect(viewFor('w_homing', run, true).next).toBe(`伤害 ${from!.damage}→${to!.damage}、弹速 ${from!.speed}→${to!.speed}、射程 ${from!.range}→${to!.range}`);
  });
});
