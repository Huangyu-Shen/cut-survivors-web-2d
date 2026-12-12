// Plan U4/KTD5: every offered card carries the lines its cut confirm shows.
// Owned cards must no longer promise gold; unowned cards must promise the
// real gold; fallback supplies can never be cut.
import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING, DEBUFF_TUNING, ENEMIES,
  LAYERS, LOOT, XP_CURVE, allCards,
} from '../../../src/content';
import { createRun, type Run } from '../../../src/game';
import { offerViews } from '../../../src/app/offers';

const CARDS = allCards();
const CARD = (id: string) => CARDS.find(card => card.id === id)!;

function arena(): Run {
  return createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 7, xpCurve: XP_CURVE, cards: CARDS, enemies: ENEMIES,
    bossDefs: BOSSES, bossScaling: BOSS_SCALING, bullets: BULLETS, combat: COMBAT_TUNING, loot: LOOT,
    cutMoves: CUT_MOVES, cutTuning: CUT_TUNING, debuffTuning: DEBUFF_TUNING,
  });
}

const viewFor = (cardId: string, run: Run, isUpgrade = false) => offerViews([{ kind: 'card', card: CARD(cardId), isUpgrade }], run)[0]!;

describe('cut confirm lines (U4)', () => {
  it('an unowned cut says the card is lost from the pool and promises real gold', () => {
    const run = arena();
    const view = viewFor('w_drone', run);
    expect(view.owned).toBe(false);
    expect(view.cuttable).toBe(true);
    expect(view.cutLines[0]).toBe('未持有 · 不会获得此卡并移出本局卡池，以后也拿不到它');
    expect(view.cutLines).toContain(`金币 +${CUT_TUNING.unownedGold}`);
  });

  it('an owned cut states that it pays no gold and keeps the effect', () => {
    const run = arena();
    const view = viewFor('w_homing', run, true);
    expect(view.owned).toBe(true);
    expect(view.cuttable).toBe(true);
    const text = view.cutLines.join(' ');
    expect(view.cutLines[0]).toBe('已持有 · 封存，失去：以后再也不能升级它（现有效果保留，腾出一格）');
    expect(text).toContain('现有效果保留');
    expect(text).toContain('不给金币');
    expect(text).not.toMatch(/金币 \+\d/);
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
