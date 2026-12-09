// Area D plan U5/KTD6: the stress page and the game start from the same run
// configuration, so a measurement is taken on the shipped rules.
import { describe, expect, it } from 'vitest';
import {
  AI_TUNING, BOSSES, BOSS_SCALING, BOSS_SUMMON_TUNING, BULLETS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING,
  DEBUFF_TUNING, ENEMIES, ESSENCE_TUNING, FIELD_TUNING, LAYERS, LOOT, MAX_LEVEL_CAP, MERCHANT, MERCHANT_PRICES,
  OFFER_TUNING, PICKUP_TUNING, SCHOOLS, SUMMON_TUNING, TRIGGER_TUNING, XP_CURVE, XP_EXTRAPOLATION, ZONE_TUNING, allCards,
} from '../../../src/content';
import { buildRunConfig } from '../../../src/app/run-config';

const KEYS = [
  'ai', 'bossDefs', 'bossScaling', 'bossSummonTuning', 'bullets', 'cards', 'combat', 'cutMoves', 'cutTuning',
  'debuffTuning', 'enemies', 'essenceTuning', 'fieldTuning', 'layers', 'loot', 'maxLevelCap', 'merchantPlan',
  'merchantPrices', 'offerTuning', 'pickupTuning', 'schools', 'seed', 'summonTuning', 'triggerTuning',
  'xpCurve', 'xpExtrapolation', 'zoneTuning',
];

describe('buildRunConfig', () => {
  it('carries every table a run needs and nothing about the stance', () => {
    const config = buildRunConfig(7);
    expect(Object.keys(config).sort()).toEqual(KEYS);
    expect('character' in config).toBe(false);
    expect(config.seed).toBe(7);
  });

  it('hands over the shipped tables themselves, not copies', () => {
    const config = buildRunConfig(1);
    expect(config.layers).toBe(LAYERS);
    expect(config.enemies).toBe(ENEMIES);
    expect(config.schools).toBe(SCHOOLS);
    expect(config.bossDefs).toBe(BOSSES);
    expect(config.bullets).toBe(BULLETS);
    expect(config.loot).toBe(LOOT);
    expect(config.combat).toBe(COMBAT_TUNING);
    expect(config.fieldTuning).toBe(FIELD_TUNING);
    expect(config.offerTuning).toBe(OFFER_TUNING);
    expect(config.cutTuning).toBe(CUT_TUNING);
    expect(config.merchantPrices).toBe(MERCHANT_PRICES);
    expect(config.ai).toBe(AI_TUNING);
    expect(config.bossScaling).toBe(BOSS_SCALING);
    expect(config.summonTuning).toBe(SUMMON_TUNING);
    expect(config.pickupTuning).toBe(PICKUP_TUNING);
    expect(config.essenceTuning).toBe(ESSENCE_TUNING);
    expect(config.zoneTuning).toBe(ZONE_TUNING);
    expect(config.debuffTuning).toBe(DEBUFF_TUNING);
    expect(config.triggerTuning).toBe(TRIGGER_TUNING);
    expect(config.bossSummonTuning).toBe(BOSS_SUMMON_TUNING);
    expect(config.xpExtrapolation).toBe(XP_EXTRAPOLATION);
    expect(config.maxLevelCap).toBe(MAX_LEVEL_CAP);
    expect(config.cutMoves).toBe(CUT_MOVES);
    expect(config.merchantPlan).toBe(MERCHANT);
    expect(config.xpCurve).toBe(XP_CURVE);
    expect(config.cards).toEqual(allCards());
  });
});
