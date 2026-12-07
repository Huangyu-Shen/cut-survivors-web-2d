// 属性汇总：姿态基础 + 卡牌加成 + 精华加成 → 最终属性。
// 调用方在每次卡组变化或精华变化时调用 compileStats；结果写入 Player。
import type { Character, EssenceTuning } from '../../content';

/** 玩家的最终属性集合。Player 持有运行时值，Stats 是它们的来源。 */
export interface PlayerStats {
  maxHp: number;
  armor: number;
  speed: number;
  /** 破甲上限，0 到 1。damage.ts 的 CombatRules.armorPenCap 是全局上限；这里是玩家贡献的部分。 */
  armorPenCap: number;
  /** 暴击率，0 到 1。 */
  critChance: number;
  /** 暴击伤害倍率，默认 1.5。 */
  critFactor: number;
  /** 护盾最大值；护盾不自动恢复，被打碎后需技能或道具补充。 */
  maxShield: number;
  /** 受到伤害的额外百分比调整；负数减伤，默认 0。 */
  takenModifier: number;
  /** 闪避率，0 到 1。 */
  dodge: number;
}

/**
 * 一个属性来源提供的加成。所有字段可选，未提供的视为 0。
 * 卡牌、精华、临时 buff 都可以产出 Modifier。
 */
export interface StatModifier {
  maxHp?: number;
  armor?: number;
  speed?: number;
  armorPenCap?: number;
  critChance?: number;
  critFactor?: number;
  maxShield?: number;
  takenModifier?: number;
  dodge?: number;
}

/**
 * 把基础属性和所有来源的加成交汇成最终属性。
 * 同一种属性的多个来源线性叠加；比例类（破甲/暴击/闪避）叠加后上限为 1。
 *
 * @example
 * const base = statsFromCharacter(character);
 * const stats = compileStats(base, cardModifiers.concat(essenceModifiers));
 * player.maxHp = stats.maxHp; player.armor = stats.armor; ...
 */
export function compileStats(base: PlayerStats, modifiers: readonly StatModifier[]): PlayerStats {
  const result: PlayerStats = { ...base };
  for (const m of modifiers) {
    if (m.maxHp !== undefined) result.maxHp += m.maxHp;
    if (m.armor !== undefined) result.armor += m.armor;
    if (m.speed !== undefined) result.speed += m.speed;
    if (m.armorPenCap !== undefined) result.armorPenCap = Math.min(1, result.armorPenCap + m.armorPenCap);
    if (m.critChance !== undefined) result.critChance = Math.min(1, result.critChance + m.critChance);
    if (m.critFactor !== undefined) result.critFactor += m.critFactor;
    if (m.maxShield !== undefined) result.maxShield += m.maxShield;
    if (m.takenModifier !== undefined) result.takenModifier += m.takenModifier;
    if (m.dodge !== undefined) result.dodge = Math.min(1, result.dodge + m.dodge);
  }
  return result;
}

/** Converts accumulated school essence counts into flat StatModifiers (`precision` -> critChance, `guard` -> armor). */
export function essenceStatModifiers(
  essence: Readonly<Record<string, number>>,
  tuning: EssenceTuning | null,
): StatModifier[] {
  if (!tuning) return [];
  const critChance = (essence.precision ?? 0) * tuning.precisionCritChance;
  const armor = (essence.guard ?? 0) * tuning.guardArmor;
  if (critChance === 0 && armor === 0) return [];
  return [{ critChance, armor }];
}

/**
 * 从一个姿态（Character）生成基础属性。
 * 基础属性只含姿态自带的数值，critFactor 由调用方从数据表注入。
 */
export function statsFromCharacter(character: Character, critFactor = 0): PlayerStats {
  return {
    maxHp: character.maxHp,
    armor: character.armor,
    speed: character.speed,
    armorPenCap: 0,
    critChance: 0,
    critFactor,
    maxShield: 0,
    takenModifier: 0,
    dodge: 0,
  };
}
