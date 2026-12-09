// Plan KTD11: which ids a run has really met. Taking, buying and cutting unlock;
// merely appearing among the offers does not; the BOSS unlocks only once its door opens.
import { describe, expect, it } from 'vitest';
import {
  AI_TUNING, BOSSES, BOSS_SCALING, BOSS_SUMMON_TUNING, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING,
  DEBUFF_TUNING, ENEMIES, ESSENCE_TUNING, FIELD_TUNING, LAYERS, LOOT, MAIN_ATTACK_GUARANTEE_LEVEL, OFFER_TUNING,
  PICKUP_TUNING, SLOT_CAPS, SUMMON_TUNING, TRIGGER_TUNING, XP_CURVE, ZONE_TUNING, allCards,
} from '../../../src/content';
import {
  applyOffer, bossDef, buildOffers, buyCard, createRun, enterPortal, sealOwnedCard, sealUnownedCard, type Run,
} from '../../../src/game';
import { createCodexStore } from '../../../src/platform';
import { seenFromRun } from '../../../src/app/codex';

const CARDS = allCards();

function makeRun(): Run {
  return createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 23, xpCurve: XP_CURVE, cards: CARDS,
    enemies: ENEMIES, bullets: BULLETS, loot: LOOT, combat: COMBAT_TUNING, ai: AI_TUNING,
    bossDefs: BOSSES, bossScaling: BOSS_SCALING, cutMoves: CUT_MOVES, cutTuning: CUT_TUNING,
    pickupTuning: PICKUP_TUNING, essenceTuning: ESSENCE_TUNING, fieldTuning: FIELD_TUNING,
    summonTuning: SUMMON_TUNING, zoneTuning: ZONE_TUNING, debuffTuning: DEBUFF_TUNING,
    triggerTuning: TRIGGER_TUNING, bossSummonTuning: BOSS_SUMMON_TUNING,
  });
}

/** A card the run neither holds nor has sealed yet. */
function freshCard(run: Run) {
  return CARDS.find(card => !run.cards.owned.includes(card.id) && !run.cards.sealed.includes(card.id))!;
}

function sync(run: Run, store: ReturnType<typeof createCodexStore>): void {
  const seen = seenFromRun(run);
  store.unlock({ seenCards: seen.cards, seenBosses: seen.bosses });
}

describe('Covers C-AE6. codex sync', () => {
  it('Covers C-AE6. starts from the real starting weapon and nothing else', () => {
    const run = makeRun();
    expect(seenFromRun(run).cards).toEqual([CHARACTERS[0]!.startingWeapon]);
    expect(seenFromRun(run).bosses).toEqual([]);
  });

  it('Covers C-AE6. unlocks a card only when it is really taken', () => {
    const run = makeRun();
    const offers = buildOffers(run, {
      slotCaps: SLOT_CAPS, mainAttackGuaranteeLevel: MAIN_ATTACK_GUARANTEE_LEVEL,
      mainSchool: run.character.school, tuning: OFFER_TUNING,
    }, run.rng, CARDS);
    const seen = new Set(seenFromRun(run).cards);
    for (const offer of offers) {
      if (offer.kind !== 'card' || run.cards.owned.includes(offer.card.id)) continue;
      expect(seen.has(offer.card.id), `candidate ${offer.card.id} must stay locked`).toBe(false);
    }
    const card = freshCard(run);
    applyOffer(run, { kind: 'card', card, isUpgrade: false }, CARDS);
    expect(seenFromRun(run).cards).toContain(card.id);
  });

  it('Covers C-AE6. unlocks a bought shelf card after the purchase is applied', () => {
    const run = makeRun();
    const card = freshCard(run);
    run.gold = 999;
    expect(buyCard(run, card, run.merchant, 10)).toBe(true);
    applyOffer(run, { kind: 'card', card, isUpgrade: false }, CARDS);
    expect(seenFromRun(run).cards).toContain(card.id);
  });

  it('Covers C-AE6. unlocks both cut cards: one held, one never held', () => {
    const run = makeRun();
    const owned = run.cards.owned[0]!;
    const unowned = freshCard(run);
    sealOwnedCard(run, owned);
    sealUnownedCard(run, unowned, CUT_TUNING);
    const seen = seenFromRun(run).cards;
    expect(seen).toContain(owned);
    expect(seen).toContain(unowned.id);
  });

  it('Covers C-AE6. unlocks only the BOSS whose door was entered', () => {
    const run = makeRun();
    run.boss.portal = { x: run.player.x, y: run.player.y };
    expect(seenFromRun(run).bosses).toEqual([]);
    enterPortal(run);
    expect(run.phase).toBe('boss');
    expect(seenFromRun(run).bosses).toEqual([bossDef(run)!.id]);
    expect(seenFromRun(run).bosses).toEqual([BOSSES[0]!.id]);
  });

  it('Covers C-AE6. writes once across repeated steps in the same state', () => {
    let writes = 0;
    const store = createCodexStore(() => ({
      getItem: () => null,
      setItem: () => { writes += 1; },
    }) as unknown as Storage);
    const run = makeRun();
    sync(run, store);
    sync(run, store);
    expect(writes).toBe(1);
  });
});
