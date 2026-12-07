// Stance traits: each stance has one passive that modifies its starting weapon's behaviour.
// Decorators wrap the base Behaviour and enrich it. Plan: encounters §5.1.
import type { Behaviour, CardState, CardWorld, TargetPreference, Point } from './behaviour';
import type { Row } from '../../content';

/**
 * 追锋·索敌优先。威胁级敌人（精英/BOSS/远程）打分 -500，任何距离差都不能反超。
 * 签名与 TargetPreference 对齐：(enemy, distance) => score，lower = better。
 */
export const zhuiFengPref: TargetPreference = (enemy: Point, distance: number): number => {
  const threat = enemy.kind === 'elite' || enemy.kind === 'boss' || enemy.kind === 'ranged' ? -500 : 0;
  return threat + distance;
};

/**
 * 连射·连贯节奏装饰器：3 次连续发射无受击 → 下一次发射额外 +1 发；受击立即清零。
 * 全部状态存在本卡的 CardState（streak / extraNext），无模块级闭包，所以两张共用此
 * 装饰器的卡各自独立计数（plan U6/KTD6）。受击信号由 stepRun 在所有卡 tick 完后统一
 * 清零，这里只读 hasTakenDamage()，不再自行清除受击标志。
 *
 * 发射判定依赖 base behaviour 修改 state.wait（冷却触发时跳到 cooldown），projectile 满足。
 */
export function lianSheTrait(base: Behaviour): Behaviour {
  return (state: CardState, row: Row, world: CardWorld, dt: number) => {
    if (world.hasTakenDamage()) {
      state.streak = 0;
      state.extraNext = false;
    }
    const effectiveRow: Row = state.extraNext ? { ...row, count: (row.count ?? 1) + 1 } : row;
    const before = state.wait;
    base(state, effectiveRow, world, dt);
    if (state.wait > before) {
      if (state.extraNext) {
        state.extraNext = false;
      } else {
        state.streak = (state.streak ?? 0) + 1;
        if (state.streak >= 3) state.extraNext = true;
      }
    }
  };
}
