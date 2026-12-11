// Game-wide tuning constants read from data/constants.json at import time.
import constants from '../../data/constants.json';

export const SLOT_CAPS: { attack: number; support: number } = constants.slot_caps;
export const REFRESH_PRICES: readonly number[] = constants.refresh_prices;
export const MAX_LEVEL_CAP: number = constants.xp.maxLevel;
export const XP_EXTRAPOLATION: number = constants.xp.extrapolation_growth;

/**
 * XP needed to reach each level, [level, total]: going from level L to L+1 costs
 * base × growth^(L-1), so the totals are those costs added up.
 */
function buildXpCurve(): (readonly [number, number])[] {
  const { base, growth, maxLevel } = constants.xp;
  const curve: (readonly [number, number])[] = [[1, 0]];
  let total = 0;
  for (let level = 2; level <= maxLevel; level++) {
    total += base * growth ** (level - 2);
    curve.push([level, Math.round(total)]);
  }
  return curve;
}
export const XP_CURVE: readonly (readonly [number, number])[] = buildXpCurve();

export interface CombatTuning {
  armorPenCap: number;
  invulnSeconds: number;
  heroRadius: number;
  enemyFlashSeconds: number;
  defaultSlowSeconds: number;
  bulletReachPad: number;
  critFactor: number;
}

export const COMBAT_TUNING: CombatTuning = {
  armorPenCap: constants.combat.armor_pen_cap,
  invulnSeconds: constants.combat.invuln_seconds,
  heroRadius: constants.combat.hero_radius,
  enemyFlashSeconds: constants.combat.enemy_flash_seconds,
  defaultSlowSeconds: constants.combat.default_slow_seconds,
  bulletReachPad: constants.combat.bullet_reach_pad,
  critFactor: constants.combat.crit_factor,
};

export interface FieldTuning {
  width: number;
  height: number;
  spawnMargin: number;
  merchantReach: number;
}

export const FIELD_TUNING: FieldTuning = {
  width: constants.field.width,
  height: constants.field.height,
  spawnMargin: constants.field.spawn_margin,
  merchantReach: constants.field.merchant_reach,
};

/** How blades fly: hit radius, how fast homing ones turn (radians per second), and how far they look for a target. */
export interface BulletTuning {
  radius: number;
  turnRate: number;
  homingReach: number;
  /** Damage multiplier of a crit before any bonus. */
  critBase: number;
  /** The most cooldown the passives may remove together. */
  cooldownCap: number;
  /** The most enemy armour any hit may ignore. */
  armorPenCap: number;
  /** Default radians between multi-blade spread when card row omits spread. */
  spread: number;
  /** A returning blade is collected once it comes this close to the hero (w_boomerang). */
  returnRadius: number;
  /** A returning blade that cannot catch the hero is removed after this many seconds. */
  returnMaxSeconds: number;
}
export const BULLETS: BulletTuning = { ...constants.bullets, armorPenCap: constants.combat.armor_pen_cap };

/** What a kill gives: XP face value falls with time on the floor (key points [seconds, multiplier]); gold drops by chance. */
export interface LootTuning {
  xpTime: readonly (readonly [number, number])[];
  goldAmount: number;
  /** Gold from the kinds that always drop some. */
  goldGuaranteed: number;
  /** Ordinary-kill gold per minute over run time, `[[seconds, gold per minute]]`. */
  incomeByTime: readonly (readonly [number, number])[];
  /** Unclaimed income never banks beyond this much gold. */
  incomeBudgetCap: number;
}
export const LOOT: LootTuning = {
  xpTime: constants.xp_time as unknown as LootTuning['xpTime'],
  ...constants.loot,
  incomeByTime: constants.loot.income_by_time as unknown as LootTuning['incomeByTime'],
  incomeBudgetCap: constants.loot.income_budget_cap,
};

export interface OfferPoolWeights {
  newSameSchoolAttack: number;
  newOtherSchoolAttack: number;
  newSameSchoolSupport: number;
  newOtherSchoolSupport: number;
  upgradeOwned: number;
}

export const OFFER_POOL_WEIGHTS = constants.offer_pool_weights;
export const OFFER_POOL_WEIGHT_VALUES: OfferPoolWeights = {
  newSameSchoolAttack: constants.offer_pool_weights.new_same_school_attack,
  newOtherSchoolAttack: constants.offer_pool_weights.new_other_school_attack,
  newSameSchoolSupport: constants.offer_pool_weights.new_same_school_support,
  newOtherSchoolSupport: constants.offer_pool_weights.new_other_school_support,
  upgradeOwned: constants.offer_pool_weights.upgrade_owned,
};

export interface OfferTuning {
  count: number;
  /** Hard ceiling on choices after luck widens the roll. */
  maxCount: number;
  earlyGuaranteeUps: number;
  fallbackHeal: number;
  fallbackGold: number;
  fallbackEssence: number;
  fallbackWeights: readonly [number, number];
  poolWeights: OfferPoolWeights;
}

export const OFFER_TUNING: OfferTuning = {
  count: constants.offers.count,
  maxCount: constants.offers.max_count,
  earlyGuaranteeUps: constants.offers.early_guarantee_ups,
  fallbackHeal: constants.offers.fallback_heal,
  fallbackGold: constants.offers.fallback_gold,
  fallbackEssence: constants.offers.fallback_essence,
  fallbackWeights: constants.offers.fallback_weights as unknown as readonly [number, number],
  poolWeights: OFFER_POOL_WEIGHT_VALUES,
};

export interface CutTuning {
  cutsPerLayer: readonly number[];
  unownedGold: number;
  unownedEssence: number;
  attenuation: number;
  attenuationFloor: number;
  maxCutsInBoss: number;
  eliteRecent: number;
  eliteMoveScale: number;
  /** Hard caps for an elite's weakened cut preview (R13). */
  eliteMaxSummons: number;
  eliteMaxShots: number;
  eliteMaxZones: number;
  eliteDashDistance: number;
}

export const CUT_TUNING: CutTuning = {
  cutsPerLayer: constants.cut.cuts_per_layer,
  unownedGold: constants.cut.unowned_gold,
  unownedEssence: constants.cut.unowned_essence,
  attenuation: constants.cut.attenuation,
  attenuationFloor: constants.cut.attenuation_floor,
  maxCutsInBoss: constants.cut.max_cuts_in_boss,
  eliteRecent: constants.cut.elite_recent,
  eliteMoveScale: constants.cut.elite_move_scale,
  eliteMaxSummons: constants.cut.elite_max_summons,
  eliteMaxShots: constants.cut.elite_max_shots,
  eliteMaxZones: constants.cut.elite_max_zones,
  eliteDashDistance: constants.cut.elite_dash_distance,
};

export interface MerchantPriceTuning {
  /** Price multiplier per card purchase, shared by every card (R10/KTD3). */
  purchasePremium: number;
  /** Separate escalation multiplier for heals, counted on its own (KTD3). */
  healPremium: number;
  /** Purchases counted before the premium stops rising, keeping the worst card tier inside the 2-4 minute band. */
  premiumCapCount: number;
  cardBasePriceNew: number;
  cardBasePriceUpgrade: number;
  healBasePrice: number;
  /** Base of the paid card removal, one step dearer than a card (KTD2). */
  deleteBasePrice: number;
  /** Escalation multiplier per card removed, capped by `premiumCapCount` like the purchase premium. */
  deletePremium: number;
  healAmount: number;
  /** Reference income over run time, gold per minute: the one clock curve every price scales with. */
  incomeReference: readonly (readonly [number, number])[];
}

export const MERCHANT_PRICES: MerchantPriceTuning = {
  purchasePremium: constants.merchant.purchase_premium,
  healPremium: constants.merchant.heal_premium,
  premiumCapCount: constants.merchant.premium_cap_count,
  cardBasePriceNew: constants.merchant.card_base_price_new,
  cardBasePriceUpgrade: constants.merchant.card_base_price_upgrade,
  healBasePrice: constants.merchant.heal_base_price,
  deleteBasePrice: constants.merchant.delete_base_price,
  deletePremium: constants.merchant.delete_premium,
  healAmount: constants.merchant.heal_amount,
  incomeReference: constants.merchant.income_reference as unknown as readonly (readonly [number, number])[],
};

/**
 * When the merchant comes, how long he stays, the warning lead and how far from
 * the hero he sets up. He walks in from beyond the screen edge at `enterSpeed`,
 * starting `enterMargin` past the `enterSpan` viewport (Area F U5).
 */
export const MERCHANT: {
  visits: readonly number[];
  stay: number;
  notice: number;
  distance: number;
  enterSpeed: number;
  enterMargin: number;
  enterSpan: readonly [number, number];
} = {
  visits: constants.merchant.visits,
  stay: constants.merchant.stay,
  notice: constants.merchant.notice,
  distance: constants.merchant.distance,
  enterSpeed: constants.merchant.enter_speed,
  enterMargin: constants.merchant.enter_margin,
  enterSpan: constants.merchant.enter_span as unknown as readonly [number, number],
};
export const MAIN_ATTACK_GUARANTEE_LEVEL: number = constants.main_attack_guarantee_level;

export interface AiTuning {
  rangedRetreatFactor: number;
  rangedTriggerFactor: number;
}

export const AI_TUNING: AiTuning = {
  rangedRetreatFactor: constants.ai.ranged_retreat_factor,
  rangedTriggerFactor: constants.ai.ranged_trigger_factor,
};

export interface BossScalingTuning {
  anchors: readonly (readonly [number, number])[];
  /** Extra multiplier per level once the hero is above the last anchor (R4). */
  aboveRefPerLevel: number;
  bountyBase: number;
  /** The gold bounty is this many times the XP one. */
  bountyGoldScale: number;
  bountyEarlyMult: number;
  bountyMidMinutes: number;
  bountyLateFloor: number;
  bountyMinCoeff: number;
}

export const BOSS_SCALING: BossScalingTuning = {
  anchors: constants.boss_scaling.anchors as unknown as readonly (readonly [number, number])[],
  aboveRefPerLevel: constants.boss_scaling.above_ref_per_level,
  bountyBase: constants.boss_scaling.bounty_base,
  bountyGoldScale: constants.boss_scaling.bounty_gold_scale,
  bountyEarlyMult: constants.boss_scaling.bounty_early_mult,
  bountyMidMinutes: constants.boss_scaling.bounty_mid_minutes,
  bountyLateFloor: constants.boss_scaling.bounty_late_floor,
  bountyMinCoeff: constants.boss_scaling.bounty_min_coeff,
};

export interface SummonTuning {
  maxTotal: number;
  maxPerKind: number;
  defaultHp: number;
  defaultRadius: number;
  aggroRadius: number;
  /** Distance multiplier that decides whether an enemy prefers a summon over the hero (KTD8). */
  tauntWeight: number;
  /** Post-hit invulnerability seconds. */
  invulnSeconds: number;
  /** Summon search radius and the "an enemy is near, so deploy" check (AS3). */
  seekRadius: number;
  /** Radius of the ring summons land on around the hero. */
  spawnRing: number;
  /** Bullet speed for shooter rows without `bulletSpeed`. */
  defaultShotSpeed: number;
  /** Extra reach beyond a summon's radius when it swings in melee. */
  meleeReach: number;
  /** Seconds one charger rush lasts. */
  chargeDuration: number;
  /** Share of hopInterval spent in the air. */
  hopAirShare: number;
  /** Radius of a hopper's landing stomp. */
  hopLandRadius: number;
  /** HP / damage / lifetime share of a split child relative to its parent. */
  splitChildShare: number;
}

export const SUMMON_TUNING: SummonTuning = {
  maxTotal: constants.summons.max_total,
  maxPerKind: constants.summons.max_per_kind,
  defaultHp: constants.summons.default_hp,
  defaultRadius: constants.summons.default_radius,
  aggroRadius: constants.summons.aggro_radius,
  tauntWeight: constants.summons.taunt_weight,
  invulnSeconds: constants.summons.invuln_seconds,
  seekRadius: constants.summons.seek_radius,
  spawnRing: constants.summons.spawn_ring,
  defaultShotSpeed: constants.summons.default_shot_speed,
  meleeReach: constants.summons.melee_reach,
  chargeDuration: constants.summons.charge_duration,
  hopAirShare: constants.summons.hop_air_share,
  hopLandRadius: constants.summons.hop_land_radius,
  splitChildShare: constants.summons.split_child_share,
};

/** Persistent ground-zone limits (plan U4). */
export interface ZoneTuning {
  maxTotal: number;
}

export const ZONE_TUNING: ZoneTuning = {
  maxTotal: constants.zones.max_total,
};

export interface PickupTuning {
  poolCapacity: number;
  basePickupRadius: number;
  magnetSpeed: number;
  healDropChance: number;
  magnetDropChance: number;
  bombDropChance: number;
  healFraction: number;
  bombEliteHpFraction: number;
}

export const PICKUP_TUNING: PickupTuning = {
  poolCapacity: constants.pickups.pool_capacity,
  basePickupRadius: constants.pickups.base_pickup_radius,
  magnetSpeed: constants.pickups.magnet_speed,
  healDropChance: constants.pickups.heal_drop_chance,
  magnetDropChance: constants.pickups.magnet_drop_chance,
  bombDropChance: constants.pickups.bomb_drop_chance,
  healFraction: constants.pickups.heal_fraction,
  bombEliteHpFraction: constants.pickups.bomb_elite_hp_fraction,
};

export interface EssenceTuning {
  precisionCritChance: number;
  barrageCooldown: number;
  meleeRadius: number;
  elementDuration: number;
  summonDamage: number;
  guardArmor: number;
}

export const ESSENCE_TUNING: EssenceTuning = {
  precisionCritChance: constants.essence.precision_crit_chance,
  barrageCooldown: constants.essence.barrage_cooldown,
  meleeRadius: constants.essence.melee_radius,
  elementDuration: constants.essence.element_duration,
  summonDamage: constants.essence.summon_damage,
  guardArmor: constants.essence.guard_armor,
};

/** 局末结余金币的换算（KTD4）：结余按这一比例折成结算分数。 */
export interface SettlementTuning {
  /** Score per one gold left at the end of the run. */
  scorePerGold: number;
}

export const SETTLEMENT_TUNING: SettlementTuning = {
  scorePerGold: constants.settlement.score_per_gold,
};

/** Returns the XP needed to reach level `level` (1-based). */
export function xpForLevel(level: number): number {
  if (level <= 1) return 0;
  // Find the row where level matches. Curve is [[level, xp], ...].
  const row = XP_CURVE.find(([lv]) => lv === level);
  if (!row) {
    // Extrapolate beyond the curve (rare).
    const last = XP_CURVE[XP_CURVE.length - 1]!;
    const extra = level - last[0];
    return Math.round(last[1] * Math.pow(XP_EXTRAPOLATION, extra));
  }
  return row[1];
}
