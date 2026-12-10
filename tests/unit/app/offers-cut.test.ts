// Plan U4/KTD5: every offered card carries the lines its cut confirm shows.
// Owned cards must no longer promise gold/essence; unowned cards must promise the
// real gold and essence; fallback supplies can never be cut.
import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING, DEBUFF_TUNING, ENEMIES,
  ESSENCE_TUNING, LAYERS, LOOT, UI_TEXT, XP_CURVE, allCards,
} from '../../../src/content';
import { createRun, essencePreview, type Run } from '../../../src/game';
import { offerViews } from '../../../src/app/offers';

const CARDS = allCards();
const CARD = (id: string) => CARDS.find(card => card.id === id)!;

function arena(): Run {
  return createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 7, xpCurve: XP_CURVE, cards: CARDS, enemies: ENEMIES,
    bossDefs: BOSSES, bossScaling: BOSS_SCALING, bullets: BULLETS, combat: COMBAT_TUNING, loot: LOOT,
    cutMoves: CUT_MOVES, cutTuning: CUT_TUNING, essenceTuning: ESSENCE_TUNING, debuffTuning: DEBUFF_TUNING,
  });
}

const viewFor = (cardId: string, run: Run, isUpgrade = false) => offerViews([{ kind: 'card', card: CARD(cardId), isUpgrade }], run)[0]!;

/** The essence line the confirm must show for one school — derived from the tuning
 *  (P1-3), never from a frozen percentage, mirroring offers.ts `essenceLine`. */
function essencePromise(school: string, run: Run): string {
  const preview = essencePreview(run, school, CUT_TUNING.unownedEssence);
  const label = UI_TEXT.essence[preview.stat] ?? preview.stat;
  const shown = String(Math.round((preview.stat === 'armor' ? preview.effective : preview.effective * 100) * 10) / 10);
  return preview.stat === 'armor' ? `${label} +${shown}` : `${label} +${shown}%`;
}

describe('cut confirm lines (U4)', () => {
  it('an unowned cut says the card is lost from the pool and promises real gold and essence', () => {
    const run = arena();
    const view = viewFor('w_drone', run);
    expect(view.owned).toBe(false);
    expect(view.cuttable).toBe(true);
    expect(view.cutLines[0]).toBe('未持有 · 不会获得此卡并移出本局卡池，以后也拿不到它');
    expect(view.cutLines).toContain(`金币 +${CUT_TUNING.unownedGold}`);
    expect(view.cutLines).toContain(essencePromise(CARD('w_drone').school, run));
  });

  it('labels the promised essence by the actual attribute for every school', () => {
    const run = arena();
    run.cardStates.length = 0;
    expect(viewFor('w_volley', run).cutLines).toContain(essencePromise(CARD('w_volley').school, run));
    expect(viewFor('w_sweep', run).cutLines).toContain(essencePromise(CARD('w_sweep').school, run));
    expect(viewFor('p_armor', run).cutLines).toContain(essencePromise(CARD('p_armor').school, run));
    expect(viewFor('w_gas', run).cutLines).toContain(essencePromise(CARD('w_gas').school, run));
    expect(viewFor('w_homing', run).cutLines).toContain(essencePromise(CARD('w_homing').school, run));
    expect(viewFor('p_might', run).cutLines).toContain(essencePromise(CARD('p_might').school, run));
  });

  it('an owned cut states that it pays no gold or essence and keeps the effect', () => {
    const run = arena();
    const view = viewFor('w_homing', run, true);
    expect(view.owned).toBe(true);
    expect(view.cuttable).toBe(true);
    const text = view.cutLines.join(' ');
    expect(view.cutLines[0]).toBe('已持有 · 封存，失去：以后再也不能升级它（现有效果保留，腾出一格）');
    expect(text).toContain('现有效果保留');
    expect(text).toContain('不给金币');
    expect(text).toContain('也不给精华');
    expect(text).not.toMatch(/金币 \+\d/);
    expect(text).not.toMatch(/(暴击率|冷却缩减|范围|持续|全部伤害|护甲) \+\d/);
  });

  it('fallback supplies cannot be cut and carry no confirm lines', () => {
    const run = arena();
    const [heal, gold, essence] = offerViews([
      { kind: 'heal', amount: 12 }, { kind: 'gold', amount: 40 }, { kind: 'essence', school: 'precision', amount: 3 },
    ], run);
    for (const view of [heal!, gold!, essence!]) {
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
