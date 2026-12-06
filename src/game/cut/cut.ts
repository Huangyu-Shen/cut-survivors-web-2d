// 剪卡（Card Sealing）core logic.
// 剪卡把一张卡从卡池中移除（玩家不再抽到/买到），并按规则给 BOSS 和精英使用。
//
// 规则基线（R9–R20）：
//   1. 攻击槽满时只能剪已持有攻击卡 → 它继续攻击、等级不变、不再出现在升级/商店
//   2. 剪未持有卡：离开卡池，到账 25 金 + 对应流派精华，预览值等于到账值
//   3. 剪卡次数 3 / 2 / 1 跨层保留；BOSS 战中不能剪；同一张卡不能剪两次
//   4. 剪 5 张后 BOSS 带 5 张招，精英带最近 2 张且按 0.3 缩小
//   5. 同类行为第二张按 0.6 衰减，下限 0.15
//   6. 零剪卡时 BOSS 只放专属招

import type { Run } from '../world/run';
import type { Card } from '../../content';

/** 剪卡次数预算 per 层。 */
export const CUTS_PER_LAYER = [3, 2, 1] as const;

/** 剪已持有卡（攻击槽满强制时）：零收益。 */
export function sealOwnedCard(run: Run, cardId: string): void {
  const idx = run.cards.owned.indexOf(cardId);
  if (idx >= 0) run.cards.owned.splice(idx, 1);
  run.cards.sealed.push(cardId);
}

/** 剪未持有卡 → 玩家获得 25 金 + 流派精华（后续 U11 接精华系统，先只加金）。 */
export function sealUnownedCard(run: Run, card: Card): { gold: number; essence: number; school: string } {
  const gold = 25;
  run.gold += gold;
  run.cards.sealed.push(card.id);
  return { gold, essence: 10, school: card.school };
}

/** 剩余剪卡次数（当前层）。剪卡跨层保留 → 累计扣减。 */
export function remainingCuts(run: Run): number {
  // Cuts a floor gives are kept, so the budget is everything given up to this floor.
  const given = CUTS_PER_LAYER.slice(0, run.layerIndex + 1).reduce((sum, n) => sum + n, 0);
  return Math.max(0, given - run.cards.sealed.length);
}

/** BOSS 战中禁止剪卡：phase === 'boss' 时返回 false。 */
export function canSealDuringBoss(run: Run): boolean {
  return run.phase !== 'boss';
}

/** 预检查：卡是否已被剪过（不能重复）。 */
export function alreadySealed(run: Run, cardId: string): boolean {
  return run.cards.sealed.includes(cardId);
}

/**
 * 同类行为衰减系数（KTD6）。
 * 第一次出现 → 1.0
 * 第二次同 school/slot → 0.6
 * 第三次 → 0.6 * 0.6 = 0.36
 * 以此类推，下限 0.15
 */
/** Same-prototype attenuation factor. First occurrence → 1.0, each additional → ×0.6, floor 0.15. */
export function prototypeAttenuation(countInPrototype: number): number {
  if (countInPrototype <= 0) return 1.0;
  const coeff = Math.pow(0.6, countInPrototype);
  return Math.max(0.15, coeff);
}

/**
 * 构建 BOSS 专属招 + 被剪卡池 = BOSS 完整招式集。
 * @param run 当前 run
 * @param maxCutsInBoss BOSS 从被剪卡池最多吸收几张（计划：5）
 * @returns 可直接用于调度的卡 id 列表（与 BOSS1_MOVES 组合使用）
 */
export function bossCutMoves(run: Run, maxCutsInBoss = 5): string[] {
  return run.cards.sealed.slice(0, maxCutsInBoss);
}

/**
 * 精英招式 = 最近 2 张被剪卡，伤害 × 0.3 缩小。
 * @param run 当前 run
 * @param maxRecent 精英从被剪卡池最多吸收最近几张（计划：2）
 */
export function eliteCutMoves(run: Run, maxRecent = 2): string[] {
  return run.cards.sealed.slice(-maxRecent);
}

/** 精英衰减系数：被剪卡作为精英招式时全部 × 0.3。 */
export const ELITE_MOVE_SCALE = 0.3;
