import type { Behaviour } from './behaviour';

/**
 * 召唤模板：冷却结束时按 row.count 在英雄周围部署召唤物。
 * 单位自身的 AI、寿命与伤害结算在 src/game/summons/ 运行时里推进；
 * 这里只负责"何时部署、部署几只"，并把再部署计时写进 CardState 供图鉴/UI 读取。
 * 数值全部来自卡片 row（damage/cooldown/count/duration 由 content NEEDS 校验）。
 */
export const summon = (): Behaviour => (state, row, world, dt) => {
  state.wait -= dt;
  state.redeployTotal = row.cooldown!;
  state.redeployLeft = Math.max(0, state.wait);
  if (state.wait > 0) return;
  const { hero } = world;
  const facing = Math.atan2(hero.faceY, hero.faceX);
  const count = row.count!;
  for (let i = 0; i < count; i++) {
    world.summon?.({ cardId: state.card.id, source: state.source, x: hero.x, y: hero.y, facing });
  }
  state.wait = row.cooldown!;
  state.redeployLeft = row.cooldown!;
};