import type { Behaviour, TargetPreference } from './behaviour';

/**
 * Fires a fan of blades at the best enemy in range; holds until one is there.
 * Accepts an optional target preference for stance-trait-specific selection.
 */
export const projectile = (pref?: TargetPreference): Behaviour => (state, row, world, dt) => {
  state.wait -= dt;
  if (state.wait > 0) return;
  const { hero } = world;
  // KTD4（由 row.backward 数据字段决定，不按卡 ID 分支）：
  // 后向卡瞄主角身后半圈里最近的敌人，没有就直接朝身后打；
  // 其他卡瞄最近的敌人，一个都没有才停手等（plan KTD15）。
  let aim: number;
  if ((row.backward ?? 0) > 0) {
    const rear = world.nearest(hero, row.range!, pref, { dirX: -hero.faceX, dirY: -hero.faceY });
    aim = rear
      ? Math.atan2(rear.y - hero.y, rear.x - hero.x)
      : Math.atan2(hero.faceY, hero.faceX) + Math.PI;
  } else {
    const target = world.nearest(hero, row.range!, pref);
    if (!target) return;
    const gx = target.x - hero.x, gy = target.y - hero.y, d = Math.hypot(gx, gy);
    // An enemy on the hero's centre still gets hit: shoot where the hero faces.
    aim = d > 0 ? Math.atan2(gy, gx) : Math.atan2(hero.faceY, hero.faceX);
  }
  state.wait = row.cooldown!;
  const count = row.count!;
  const baseSpread = world.defaultSpread ?? 0;
  // `spread` is the whole fan in radians; without it each gap uses injected defaultSpread.
  const gap = count > 1 ? (row.spread ?? baseSpread * (count - 1)) / (count - 1) : 0;
  // The optional burst is data-driven: a row without burstRadius fires a plain blade (invariant I1).
  const burst = row.burstRadius !== undefined
    ? {
      radius: row.burstRadius,
      damage: row.burstDamage ?? 0,
      burn: row.burnDamage !== undefined
        ? { damage: row.burnDamage, duration: row.burnDuration ?? 0, tick: row.burnTick ?? 0 }
        : undefined,
    }
    : undefined;
  // Affix behaviours are data-driven row fields; a row without them fires a plain blade.
  const bounce = (row.bounce ?? 0) > 0 ? { count: row.bounce!, range: row.bounceRange ?? 0 } : undefined;
  const split = (row.splitCount ?? 0) > 0
    ? { count: row.splitCount!, scale: row.splitScale ?? 0, depth: row.splitDepth ?? 1, spread: row.splitSpread ?? 0, range: row.splitRange ?? 0 }
    : undefined;
  const hitBurst = row.hitBurstRadius !== undefined ? { radius: row.hitBurstRadius, scale: row.hitBurstScale ?? 0 } : undefined;
  for (let i = 0; i < count; i++) {
    const angle = aim + (i - (count - 1) / 2) * gap;
    world.shoot({
      x: hero.x, y: hero.y, dx: Math.cos(angle), dy: Math.sin(angle),
      speed: row.speed!, range: row.range!, damage: row.damage!, pierce: row.pierce!, homing: row.homing! > 0, source: state.source,
      width: row.width, armorPen: row.armorPen, cardId: state.card.id,
      returning: (row.returning ?? 0) > 0, returnDamageScale: row.returnDamageScale, burst,
      push: row.knockback, slow: row.slow, slowFor: row.slowDuration,
      mark: row.stackMax !== undefined ? { max: row.stackMax, damage: row.stackDamage! } : undefined,
      bounce, split, hitBurst: hitBurst ? { radius: hitBurst.radius, damage: row.damage! * hitBurst.scale } : undefined,
    });
  }
};
