// The content tables one run is built from, in one place so the game and the
// stress page start from exactly the same rules (Area D plan KTD6). Pure data
// wiring: no behaviour lives here.
import {
  AI_TUNING, BOSSES, BOSS_SCALING, BOSS_SUMMON_TUNING, BULLETS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING,
  DEBUFF_TUNING, ENEMIES, FIELD_TUNING, LAYERS, LOOT, MAX_LEVEL_CAP, MERCHANT, MERCHANT_PRICES,
  AFFIXES, DIFFICULTY, OFFER_TUNING, PICKUP_TUNING, SCHOOLS, SUMMON_TUNING, TRIGGER_TUNING, XP_CURVE, XP_EXTRAPOLATION, ZONE_TUNING, allCards,
} from '../content';

/** Everything a run needs except the stance that starts it. */
export interface RunConfig {
  layers: typeof LAYERS;
  seed: number;
  xpCurve: typeof XP_CURVE;
  cards: ReturnType<typeof allCards>;
  enemies: typeof ENEMIES;
  schools: typeof SCHOOLS;
  bossDefs: typeof BOSSES;
  bullets: typeof BULLETS;
  loot: typeof LOOT;
  combat: typeof COMBAT_TUNING;
  fieldTuning: typeof FIELD_TUNING;
  offerTuning: typeof OFFER_TUNING;
  cutTuning: typeof CUT_TUNING;
  affixes: typeof AFFIXES;
  merchantPrices: typeof MERCHANT_PRICES;
  ai: typeof AI_TUNING;
  bossScaling: typeof BOSS_SCALING;
  difficulty: typeof DIFFICULTY;
  summonTuning: typeof SUMMON_TUNING;
  pickupTuning: typeof PICKUP_TUNING;
  zoneTuning: typeof ZONE_TUNING;
  debuffTuning: typeof DEBUFF_TUNING;
  triggerTuning: typeof TRIGGER_TUNING;
  bossSummonTuning: typeof BOSS_SUMMON_TUNING;
  xpExtrapolation: typeof XP_EXTRAPOLATION;
  maxLevelCap: typeof MAX_LEVEL_CAP;
  cutMoves: typeof CUT_MOVES;
  merchantPlan: typeof MERCHANT;
}

/**
 * Builds the injected config for a run with `seed`. The game passes its stance on
 * top; the stress page builds the same run without a rendering choice.
 *
 * @example
 * const run = createRun({ character: CHARACTERS[0]!, ...buildRunConfig(SEED) });
 */
export function buildRunConfig(seed: number): RunConfig {
  return {
    layers: LAYERS,
    seed,
    xpCurve: XP_CURVE,
    cards: allCards(),
    enemies: ENEMIES,
    schools: SCHOOLS,
    bossDefs: BOSSES,
    bullets: BULLETS,
    loot: LOOT,
    combat: COMBAT_TUNING,
    fieldTuning: FIELD_TUNING,
    offerTuning: OFFER_TUNING,
    cutTuning: CUT_TUNING,
    affixes: AFFIXES,
    merchantPrices: MERCHANT_PRICES,
    ai: AI_TUNING,
    bossScaling: BOSS_SCALING,
    difficulty: DIFFICULTY,
    summonTuning: SUMMON_TUNING,
    pickupTuning: PICKUP_TUNING,
    zoneTuning: ZONE_TUNING,
    debuffTuning: DEBUFF_TUNING,
    triggerTuning: TRIGGER_TUNING,
    bossSummonTuning: BOSS_SUMMON_TUNING,
    xpExtrapolation: XP_EXTRAPOLATION,
    maxLevelCap: MAX_LEVEL_CAP,
    cutMoves: CUT_MOVES,
    merchantPlan: MERCHANT,
  };
}
