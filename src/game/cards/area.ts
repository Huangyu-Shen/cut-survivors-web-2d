import type { Row } from '../../content';
import type { Behaviour } from './behaviour';

/**
 * The single place that decides whether an area row is persistent (plan KTD3):
 * a duration over one second, or any fan (arc) row, lives on the ground as a zone;
 * everything else lands as one instant burst.
 */
export const isPersistentArea = (row: Row): boolean => (row.duration ?? 0) > 1 || row.arc !== undefined;

/**
 * Area effect: every cooldown a burst lands, hitting everything inside row.radius.
 * With row.range it falls on the nearest enemy within that range (a strike); without, around the hero.
 * Persistent rows (duration > 1 or a fan) place a ground zone instead (plan U4).
 * Extra row numbers: knockback (slide enemies out), pull (slide them in), slow and slowDuration,
 * shield and shieldCap (the hero gains shield), goldPerHit with goldCap (per cast), blockCount (a
 * wall anchored ahead), needsTarget (hold the cooldown until an enemy is inside the radius).
 */
export const area = (): Behaviour => (state, row, world, dt) => {
  state.wait = Math.max(0, state.wait - dt);
  // A shield-break row never fires on its own; the reaction dispatcher owns it and only
  // triggers when the shield crosses the threshold, so zero shield has no fallback (plan U5/KTD5).
  if (row.shieldBreakThreshold !== undefined) return;
  if (state.wait > 0) return;
  if (row.needsTarget && !world.nearest(world.hero, row.radius!)) return;
  let { x, y } = world.hero;
  let aimX = world.hero.faceX, aimY = world.hero.faceY;
  if (row.range !== undefined) {
    const target = world.nearest(world.hero, row.range);
    if (!target) return;
    x = target.x; y = target.y;
    const dx = target.x - world.hero.x, dy = target.y - world.hero.y, d = Math.hypot(dx, dy);
    if (d > 0) { aimX = dx / d; aimY = dy / d; }
  } else if (row.arc !== undefined) {
    // KTD4: 扇形区域瞄向半径内最近的敌人，没有目标才用朝向——边退边打也能喷到追兵。
    const target = world.nearest(world.hero, row.radius!);
    if (target) {
      const dx = target.x - world.hero.x, dy = target.y - world.hero.y, d = Math.hypot(dx, dy);
      if (d > 0) { aimX = dx / d; aimY = dy / d; }
    }
  }
  // A wall anchors ahead of the hero along his facing, not on top of him (plan U4).
  if (row.blockCount !== undefined) {
    x = world.hero.x + world.hero.faceX * row.radius!;
    y = world.hero.y + world.hero.faceY * row.radius!;
  }
  state.wait = row.cooldown!;
  if (isPersistentArea(row)) {
    const fan = row.arc !== undefined;
    world.zone({
      x, y,
      radius: row.radius!,
      damage: row.damage!,
      duration: row.duration!,
      // A fan pulses count times across its duration; other zones tick on their own row.tick.
      tickInterval: fan ? row.duration! / row.count! : row.tick!,
      arc: row.arc,
      aimX: fan ? aimX : undefined,
      aimY: fan ? aimY : undefined,
      blockCount: row.blockCount,
      slow: row.slow, slowFor: row.slowDuration,
      goldPerHit: row.goldPerHit, goldCap: row.goldCap,
    });
    return;
  }
  world.shoot({
    x, y,
    dx: 0, dy: 0,
    speed: 0, range: row.radius!, damage: row.damage!,
    pierce: 0, homing: false, source: state.source,
    push: row.pull ? -row.pull : row.knockback,
    slow: row.slow, slowFor: row.slowDuration,
    shield: row.shield, shieldCap: row.shieldCap,
    goldPerHit: row.goldPerHit,
    // One purse per cast, so the cap on the card holds across everything the cast hits.
    purse: row.goldCap === undefined ? undefined : { left: row.goldCap },
    clearMax: row.clearMax,
  });
};