// Stance traits: each stance has one passive that modifies its starting weapon's behaviour.
// Decorators wrap the base Behaviour and enrich it. Plan: encounters §5.1.
// All numbers are injected from data/characters.json `traitTuning` (Area E U5/KTD6).
import type { Behaviour, CardState, CardWorld, TargetPreference } from './behaviour';
import type { LianSheTuning, Row, ZhuiFengTuning } from '../../content';

/**
 * 追锋·索敌优先。威胁级敌人（`threatKinds`）打分 `threatBonus`，任何距离差都不能反超。
 * 签名与 TargetPreference 对齐：(enemy, distance) => score，lower = better。
 */
export function zhuiFengPref(tuning: ZhuiFengTuning): TargetPreference {
  return (enemy, distance) => (enemy.kind !== undefined && tuning.threatKinds.includes(enemy.kind) ? tuning.threatBonus : 0) + distance;
}

/**
 * 连射·连贯节奏装饰器：连续 `streak` 次发射无受击 → 下一次发射额外 +`extraShots` 发；受击立即清零。
 * 全部状态存在本卡的 CardState（streak / extraNext），无模块级闭包，所以两张共用此
 * 装饰器的卡各自独立计数（plan U6/KTD6）。受击信号由 stepRun 在所有卡 tick 完后统一
 * 清零，这里只读 hasTakenDamage()，不再自行清除受击标志。
 *
 * 发射判定依赖 base behaviour 修改 state.wait（冷却触发时跳到 cooldown），projectile 满足。
 */
export function lianSheTrait(base: Behaviour, tuning: LianSheTuning): Behaviour {
  return (state: CardState, row: Row, world: CardWorld, dt: number) => {
    if (world.hasTakenDamage()) {
      state.streak = 0;
      state.extraNext = false;
    }
    const effectiveRow: Row = state.extraNext ? { ...row, count: (row.count ?? 1) + tuning.extraShots } : row;
    const before = state.wait;
    base(state, effectiveRow, world, dt);
    if (state.wait > before) {
      if (state.extraNext) {
        state.extraNext = false;
      } else {
        state.streak = (state.streak ?? 0) + 1;
        if (state.streak >= tuning.streak) state.extraNext = true;
      }
    }
  };
}
