import type { Behaviour } from './behaviour';

/**
 * Melee blade swing: short-range hit every cooldown, resolved immediately by the caller.
 * Reads the card's own extras (plan U3): arc (fan), knockback (push), stackMax/stackDamage
 * (mark), goldPercentDamage/goldCost (debt blade), hitsPerCooldown (burst cuts inside one
 * cooldown window, w_frenzy).
 */
export const melee = (): Behaviour => (state, row, world, dt) => {
  const swing = () => {
    const { hero } = world;
    // KTD4: 有弧的斩击瞄向半径内最近的敌人，没有目标才用朝向——
    // 边退边打（背对追兵）时也能扫到追兵，由 row.arc 数据字段决定，不按卡 ID 分支。
    let dx = hero.faceX, dy = hero.faceY;
    if (row.arc !== undefined) {
      const target = world.nearest(hero, row.radius!);
      if (target) {
        const ax = target.x - hero.x, ay = target.y - hero.y, d = Math.hypot(ax, ay);
        if (d > 0) { dx = ax / d; dy = ay / d; }
      }
    }
    world.shoot({
      x: hero.x, y: hero.y,
      dx, dy,
      speed: 0, range: row.radius!, damage: row.damage!,
      pierce: 1, homing: false, source: state.source,
      arc: row.arc,
      push: row.knockback,
      mark: row.stackMax !== undefined ? { max: row.stackMax, damage: row.stackDamage! } : undefined,
      goldPct: row.goldPercentDamage,
      goldCost: row.goldCost,
    });
  };
  // Burst cuts owed from the current cooldown land first, spaced cooldown / hits apart.
  if ((state.burstLeft ?? 0) > 0) {
    state.burstWait = (state.burstWait ?? 0) - dt;
    if (state.burstWait <= 0) {
      swing();
      state.burstLeft = state.burstLeft! - 1;
      state.burstWait += row.cooldown! / row.hitsPerCooldown!;
    }
  }
  state.wait -= dt;
  if (state.wait > 0) return;
  state.wait = row.cooldown!;
  swing();
  const hits = row.hitsPerCooldown ?? 1;
  if (hits > 1) {
    state.burstLeft = hits - 1;
    state.burstWait = row.cooldown! / hits;
  }
};