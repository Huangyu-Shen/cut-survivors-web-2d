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
 * 连射·连贯节奏装饰器：3 次连续发射无受击 → 下一次发射额外 +1 发；
 * 受击立即清零 streak。通过 spread row 注入临时 count 覆盖。
 *
 * Fires detection 依赖 base behaviour 修改 state.wait（冷却触发时会跳到 cooldown）。
 * 要求 base 实现遵循此约定（projectile 满足）。
 */
export function lianSheTrait(base: Behaviour): Behaviour {
  let streak = 0;
  let grantExtraOnNext = false;
  // 跨 CardWorld 调用共享上次 read 的状态，避免同帧多次 reset。
  let lastObserved = false;

  return (state: CardState, row: Row, world: CardWorld, dt: number) => {
    const hitNow = world.hasTakenDamage();
    if (hitNow && !lastObserved) {
      streak = 0;
      grantExtraOnNext = false;
    }
    lastObserved = hitNow;
    const effectiveRow: Row = grantExtraOnNext
      ? { ...row, count: (row.count ?? 1) + 1 }
      : row;
    const before = state.wait;
    base(state, effectiveRow, world, dt);
    const fired = state.wait > before;
    if (fired) {
      if (grantExtraOnNext) {
        grantExtraOnNext = false;
      } else {
        streak += 1;
        if (streak >= 3) grantExtraOnNext = true;
      }
      // 发射成功后让 world 清掉 hit 标志（本帧受击已被观察），避免下一帧重复 reset。
      // 真实游戏由上层 markHit 自己也会清；这里做幂等清理防御同帧多次触发。
      world.markHit();
    }
  };
}
