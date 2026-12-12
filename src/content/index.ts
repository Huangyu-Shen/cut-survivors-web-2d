// The tables in data/, typed. Game code gets its values from here as
// arguments, so rules never read a file themselves.
import config from '../../data/config.json';

export { readHordeTuning, type HordeTuning } from './horde';
export {
  CHARACTERS, LAYERS, LEGACY_LIAN_SHE, LEGACY_ZHUI_FENG, TRAITS, characterById, readCharacters, readLayers,
  type Character, type Layer, type LianSheTuning, type Trait, type TraitTuning, type ZhuiFengTuning,
} from './characters';
export {
  BOSSES, BOSS_ACTIONS, BOSS_SUMMON_TUNING, CUT_MOVES, DEBUFF_TUNING, TRIGGER_TUNING,
  readBosses, readBossSummonTuning, readCutMoves, readDebuffTuning, readTriggerTuning,
  type BossAction, type BossCodexDef, type BossCriticalDef, type BossDef, type BossMoveDef, type BossSummonTuning,
  type CutCaps, type CutMoveTuning, type DebuffTuning, type ShapeDef, type TriggerTuning,
} from './bosses';
export { DIFFICULTY, readDifficulty, type AdaptiveTuning, type DifficultyTuning, type LayerBase, type RageGrowth } from './difficulty';
export { ENEMIES, enemyById, readEnemies, type EnemyAI, type EnemyDef } from './enemies';
export { PALETTE, SUMMON_LOOKS, readSummonLooks, type CampLook, type FigureLook, type SummonLooks, type SummonStates } from './summon-looks';
export { DEBUFF_KINDS, ENEMY, RENDER_LOOKS, SCHOOL_COLORS, readRenderLooks, type CrowdLooks, type DebuffName, type BudgetLooks, type EffectLooks, type EnemyPalette, type HeroLooks, type MotionLooks, type PickupLooks, type RenderLooks } from './render-looks';
export { ICON_ATTRIBUTION, MISC_ICONS, cardIcon, cutMark, iconPath, iconSvg, pickupIcon, type CutMark } from './icons';

/** The seed of a run when the address gives none. */
export const SEED: number = config.seed;

/** Master volume, 0 to 1. */
export const VOLUME: number = config.volume.value;

export { AFFIXES_PER_CARD, DEBUFF_FIELDS, FAMILIES, MAX_LEVEL, MIN_WARNING, PROTOTYPES, ROSTER, SCHOOLS, TEMPLATES, TRIGGER_FIELDS, allCards, readBossBlock, readCards, type BossBlock, type Card, type DebuffField, type Family, type Prototype, type RosterEntry, type Row, type School, type Template, type TriggerField } from './cards';
export { AFFIXES, checkCardAffixes, readAffixes, type Affix, type RowPatch } from './affixes';
export {
  ATTACK_FORMS, ATTACK_IMPACTS, ATTACK_MARK_CAP, ATTACK_TRAILS, TRAIL_TUNING, attackLook, checkLookCards, readAttackLooks,
  type AttackForm, type AttackImpact, type AttackLook, type AttackTrail, type LookState, type TrailTuning,
} from './attack-looks';
export { GUIDE_IDS, UI_TEXT, readUiText, type GuideId, type GuideText, type UiText } from './ui-text';
export {
  AI_TUNING, BOSS_SCALING, BULLETS, COMBAT_TUNING, CUT_TUNING, FIELD_TUNING, LOOT,
  MAIN_ATTACK_GUARANTEE_LEVEL, MAX_LEVEL_CAP, MERCHANT, MERCHANT_PRICES, OFFER_POOL_WEIGHTS,
  OFFER_POOL_WEIGHT_VALUES, OFFER_TUNING, PICKUP_TUNING, REFRESH_PRICES, SETTLEMENT_TUNING, SLOT_CAPS,
  SUMMON_TUNING, XP_CURVE, XP_EXTRAPOLATION, ZONE_TUNING, xpForLevel,
  type AiTuning, type BossScalingTuning, type BulletTuning, type CombatTuning,
  type CutTuning, type FieldTuning, type LootTuning, type MerchantPriceTuning,
  type OfferPoolWeights, type OfferTuning, type PickupTuning, type SettlementTuning, type SummonTuning, type ZoneTuning,
} from './constants';
export { STATS_VIEW, readStatsView, type DamagePanelLooks, type PerfLooks, type StatsView } from './stats-view';
export { RUN_LOG, type RunLogLooks } from './run-log';
