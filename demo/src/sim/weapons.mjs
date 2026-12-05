import { resolveMilestoneAtLevel, computeReducedDamage, computeFinalCooldown } from './attributes.mjs';

const DEFAULT_TARGET_HIT_RADIUS = 18;
const RADIAL_PATTERNS = new Set([
  'nway_burst',
  'radial_needles',
  'cardinal_scaling',
  'shield_scaled_ring',
  'oct_fountain',
]);
const SELF_AURA_PATTERNS = new Set(['pulse_aura', 'missing_hp_aura', 'shield_siphon']);

/**
 * Damage a target enemy or boss and award kill stats cleanly.
 * Uses shared computeReducedDamage for armor + aura + shield reduction.
 */
export function applyDamageToTarget(run, target, rawDamage, isCrit = false, stats = null) {
  if (!target || target.hp <= 0 || rawDamage <= 0) return { dealt: 0, killed: false };

  const { shieldAbsorbed, hpDamage, totalReduced: effective } = computeReducedDamage({
    rawDamage,
    armor: target.armor ?? 0,
    auraReduction: target.auraReduction ? 1 - target.auraReduction : 1,
    shield: target.shield ?? 0,
  });

  if (shieldAbsorbed > 0) {
    target.shield -= shieldAbsorbed;
  }
  target.hp -= hpDamage;
  target.hitFlashUntil = run.clock.t + 0.1;
  target.lastCrit = isCrit;
  run.totalHitCount = (run.totalHitCount ?? 0) + 1;
  if (run.hitSparksQueue && run.hitSparksQueue.length < 40) {
    run.hitSparksQueue.push({ x: target.x, y: target.y, isCrit });
  }
  const killed = target.hp <= 0;
  if (killed) {
    target.hp = 0;
  }
  if (stats && run.player && run.player.hp > 0) {
    const maxHp = stats.effectiveMaxHp ?? run.player.maxHp ?? 100;
    let heal = 0;
    if (stats.lifestealPct > 0 && hpDamage > 0) {
      heal += hpDamage * stats.lifestealPct;
    }
    if (killed && stats.healOnKill > 0) {
      heal += stats.healOnKill;
    }
    if (heal > 0) {
      run.player.hp = Math.min(maxHp, run.player.hp + heal);
    }
  }
  return { dealt: effective, killed };
}

/**
 * Reach against the BOSS: its whole visible body counts. targetPad is the part of maxRange that only
 * stands in for an ordinary enemy's body size, which the BOSS radius replaces.
 */
function bossReachSq(boss, maxRange, targetPad = 0) {
  const reach = maxRange - targetPad + (boss.radius ?? 0);
  return reach * reach;
}

export function forEachTargetInRange(run, x, y, maxRange, fn, targetPad = 0) {
  const maxSq = maxRange * maxRange;
  for (const e of run.enemies) {
    if (e.hp <= 0) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const dSq = dx * dx + dy * dy;
    if (dSq <= maxSq) fn(e, dSq);
  }
  const b = run.boss;
  if (b && b.hp > 0) {
    const dx = b.x - x;
    const dy = b.y - y;
    const dSq = dx * dx + dy * dy;
    if (dSq <= bossReachSq(b, maxRange, targetPad)) fn(b, dSq);
  }
}

function findNearestTarget(run, x, y, maxRange, excludeIds = null) {
  let best = null;
  let bestSq = maxRange * maxRange;
  forEachTargetInRange(run, x, y, maxRange, (target, dSq) => {
    if (excludeIds && excludeIds.has(target.id)) return;
    if (dSq < bestSq || best === null) {
      bestSq = dSq;
      best = target;
    }
  });
  return best;
}

/**
 * Find enemies sorted by distance from a world position.
 */
export function findTargetsInRange(run, x, y, maxRange = 9999) {
  const within = [];
  forEachTargetInRange(run, x, y, maxRange, (target, dSq) => {
    within.push({ target, dist: Math.sqrt(dSq) });
  });
  if (within.length > 1) {
    within.sort((a, b) => a.dist - b.dist);
  }
  return within;
}

/**
 * Return the N nearest targets (or all if fewer) in range, no full sort needed.
 * Uses partial insertion to avoid sorting the entire range.
 */
export function nearestN(run, x, y, maxRange, n) {
  const maxSq = maxRange * maxRange;
  const result = [];
  const insert = (target, dSq) => {
    for (let i = 0; i < result.length; i++) {
      if (dSq < result[i].dSq) {
        result.splice(i, 0, { target, dSq });
        if (result.length > n) result.pop();
        return;
      }
    }
    if (result.length < n) result.push({ target, dSq });
  };
  for (const e of run.enemies) {
    if (e.hp <= 0) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const dSq = dx * dx + dy * dy;
    if (dSq <= maxSq) insert(e, dSq);
  }
  const b = run.boss;
  if (b && b.hp > 0) {
    const dx = b.x - x;
    const dy = b.y - y;
    const dSq = dx * dx + dy * dy;
    if (dSq <= bossReachSq(b, maxRange)) insert(b, dSq);
  }
  return result.map(({ target }) => target);
}

/**
 * Execute one chain-lightning / prism bounce strike bounded by depth <= 2 and frame budget <= 200.
 */
export function triggerChainStrike({
  run,
  originX,
  originY,
  damage,
  jumps = 3,
  jumpRange = 240,
  depth = 0,
  budget,
  constants,
  stats = null,
}) {
  if (depth > (constants.triggerDepthMax ?? 2)) return 0;
  if (!budget || budget.frameTriggers >= (constants.triggerPerFrameMax ?? 200)) return 0;

  let curX = originX;
  let curY = originY;
  const hitIds = new Set();
  let struck = 0;

  for (let i = 0; i < jumps; i++) {
    if (budget.frameTriggers >= (constants.triggerPerFrameMax ?? 200)) break;
    const next = findNearestTarget(run, curX, curY, jumpRange, hitIds);
    if (!next) break;

    const entityCdUntil = budget.perEntityLastHit.get(next.id) || -1;
    if (run.clock.t < entityCdUntil) {
      hitIds.add(next.id);
      continue;
    }

    budget.frameTriggers += 1;
    budget.perEntityLastHit.set(next.id, run.clock.t + (constants.triggerEntityCooldownSec ?? 0.1));
    applyDamageToTarget(run, next, damage, false, stats);
    hitIds.add(next.id);
    curX = next.x;
    curY = next.y;
    struck += 1;
  }
  return struck;
}

/**
 * Where the blades of an orbit weapon are at time t, relative to the player. Hits and drawing share this.
 * @returns {{radius:number, hitRadius:number, angles:number[]}}
 */
export function orbitGeometry(entry, stats = {}, t = 0) {
  const ms = resolveMilestoneAtLevel(entry.card.playerSpec.milestones, entry.level) || {};
  const areaMult = 1 + (stats.areaPct ?? 0);
  const count = Math.max(2, Math.round((ms.count ?? 1) + (stats.amountBonus ?? 0)));
  return {
    radius: (ms.orbit_radius ?? 96) * areaMult,
    hitRadius: 34 * areaMult,
    angles: Array.from({ length: count }, (_, i) => (Math.PI * 2 * i) / count + t * (ms.spin_speed ?? 2.8)),
  };
}

/**
 * Execute a single weapon/trigger card firing once against enemies/boss.
 */
export function fireWeaponCard(run, entry, stats, constants, inputState, budget) {
  run.weaponCastCount = (run.weaponCastCount ?? 0) + 1;
  const card = entry.card;
  const spec = card.playerSpec;
  const ms = resolveMilestoneAtLevel(spec.milestones, entry.level) || {};
  const mightMult = 1 + (stats.mightPct ?? 0);
  const areaMult = 1 + (stats.areaPct ?? 0);
  const speedMult = 1 + (stats.projSpeedPct ?? 0);
  const durMult = 1 + (stats.durationPct ?? 0);
  const isCrit = run.rng.next() < (stats.critChance ?? 0);
  const critFactor = isCrit ? (stats.critMult ?? 1.5) : 1;

  const missingHpRatio = Math.max(0, 1 - run.player.hp / Math.max(1, run.player.maxHp));
  const dmgBonus = 1 + missingHpRatio * (ms.missing_hp_ratio ?? (ms.missing_hp_scale ?? 0));
  const dmg = Math.max(1, Math.round((ms.damage ?? 16) * mightMult * critFactor * dmgBonus));
  const count = Math.max(1, Math.round((ms.count ?? 1) + (stats.amountBonus ?? 0)));

  const px = run.player.x;
  const py = run.player.y;
  const dir = inputState?.lastMoveDir || { x: 1, y: 0 };
  const nearestTarget = findNearestTarget(run, px, py, 900);
  const aimAngle = nearestTarget
    ? Math.atan2(nearestTarget.y - py, nearestTarget.x - px)
    : Math.atan2(dir.y, dir.x);

  const tpl = spec.template;

  if (tpl === 'projectile') {
    fireProjectileWeapon(run, entry, ms, { count, dmg, isCrit, px, py, dir, aimAngle, areaMult, speedMult, durMult });
    return;
  }

  if (tpl === 'melee') {
    const reach = (ms.radius ?? (ms.range ?? 110)) * areaMult;
    forEachTargetInRange(run, px, py, reach, (target) => applyDamageToTarget(run, target, dmg, isCrit, stats));
    return;
  }

  if (tpl === 'orbit') {
    const orbit = orbitGeometry(entry, stats, run.clock.t);
    for (const ang of orbit.angles) {
      const bx = px + Math.cos(ang) * orbit.radius;
      const by = py + Math.sin(ang) * orbit.radius;
      forEachTargetInRange(run, bx, by, orbit.hitRadius, (target) => applyDamageToTarget(run, target, dmg, isCrit, stats));
    }
    return;
  }

  if (tpl === 'area') {
    fireAreaWeapon(run, card, spec, ms, stats, constants, { count, dmg, isCrit, px, py, areaMult, durMult });
    return;
  }

  if (tpl === 'trigger') {
    triggerChainStrike({
      run,
      originX: px,
      originY: py,
      damage: dmg,
      jumps: ms.jumps ?? 3,
      jumpRange: (ms.jump_range ?? 240) * areaMult,
      depth: 0,
      budget,
      constants,
      stats,
    });
  }
}

function fireProjectileWeapon(run, entry, ms, ctx) {
  const { count, dmg, isCrit, px, py, dir, aimAngle, areaMult, speedMult, durMult } = ctx;
  const card = entry.card;
  const spec = card.playerSpec;
  const projSpeed = (ms.speed ?? 340) * speedMult * (entry.tunaBias === 'speed' ? 1.25 : 1);
  const range = (ms.range ?? 620) * areaMult;
  const pierce = ms.pierce ?? 1;
  const spreadRad = (ms.spread_deg ?? 18) * (Math.PI / 180);

  for (let i = 0; i < count; i++) {
    let angle = aimAngle;
    if (spec.pattern === 'random_spray') {
      angle = run.rng.range(0, Math.PI * 2);
    } else if (RADIAL_PATTERNS.has(spec.pattern)) {
      angle = (Math.PI * 2 * i) / count;
    } else if (spec.pattern === 'backward_heavy') {
      angle = Math.atan2(-dir.y, -dir.x) + (i - (count - 1) / 2) * 0.14;
    } else if (spec.pattern === 'facing_rapid') {
      angle = Math.atan2(dir.y, dir.x) + (i - (count - 1) / 2) * 0.08;
    } else if (count > 1) {
      angle = aimAngle + (i - (count - 1) / 2) * (spreadRad / Math.max(1, count - 1));
    }

    run.friendlyProjectiles.push({
      id: `fp_${run.clock.t.toFixed(3)}_${i}_${card.id}`,
      cardId: card.id,
      pattern: spec.pattern,
      x: px,
      y: py,
      vx: Math.cos(angle) * projSpeed,
      vy: Math.sin(angle) * projSpeed,
      speed: projSpeed,
      damage: dmg,
      isCrit,
      radius: 8 * areaMult,
      pierce,
      hitIds: new Set(),
      traveled: 0,
      maxRange: range,
      homing: spec.pattern === 'homing',
      boomerang: spec.pattern === 'boomerang',
      returning: false,
      ricochet: spec.pattern === 'ricochet',
      expireAt: ms.duration ? run.clock.t + ms.duration * durMult : run.clock.t + 4.5,
    });
  }
}

function fireAreaWeapon(run, card, spec, ms, stats, constants, ctx) {
  const { count, dmg, isCrit, px, py, areaMult, durMult } = ctx;
  const zRadius = (ms.radius ?? 75) * areaMult;
  const zDuration = (ms.duration ?? 1.2) * durMult;
  const isSelfAura = SELF_AURA_PATTERNS.has(spec.pattern);
  const nearestTargets = isSelfAura ? [] : nearestN(run, px, py, 900, Math.min(4, count));

  for (let i = 0; i < Math.min(4, count); i++) {
    const focusTarget = nearestTargets[i % Math.max(1, nearestTargets.length)];
    const zx = isSelfAura ? px : focusTarget ? focusTarget.x : px + run.rng.range(-180, 180);
    const zy = isSelfAura ? py : focusTarget ? focusTarget.y : py + run.rng.range(-140, 140);

    if (ms.duration && ms.duration > 0.6) {
      run.zones.push({
        cardId: card.id,
        x: zx,
        y: zy,
        radius: zRadius,
        damage: dmg,
        isCrit,
        slowPct: ms.slow_pct ?? 0,
        nextTickAt: run.clock.t,
        tickInterval: constants.areaTickIntervalSec ?? 0.5,
        expireAt: run.clock.t + zDuration,
        followPlayer: spec.pattern === 'pulse_aura' || spec.pattern === 'missing_hp_aura',
      });
    } else {
      forEachTargetInRange(run, zx, zy, zRadius, (target) => applyDamageToTarget(run, target, dmg, isCrit, stats));
    }
  }
  if (ms.shield_gain) {
    run.player.shield = Math.min(Math.max(stats.shieldMax ?? 60, 40), run.player.shield + ms.shield_gain);
  }
  if (ms.collect_gold) {
    for (const g of run.goldPickups) {
      g.magnetized = true;
    }
  }
}

/**
 * Step weapon cooldowns, projectile flight, and active persistent friendly zones.
 */
export function stepWeapons(run, dt, stats, constants, inputState) {
  const t = run.clock.t;
  const triggerBudget = { frameTriggers: 0, perEntityLastHit: new Map() };

  for (const entry of run.ownedCards.values()) {
    const tpl = entry.card.playerSpec?.template;
    if (tpl !== 'projectile' && tpl !== 'melee' && tpl !== 'orbit' && tpl !== 'area' && tpl !== 'trigger') {
      continue;
    }

    const baseCd = entry.card.playerSpec.baseCooldown ?? 1.2;
    const readyAt = run.activeWeaponsCooldowns.get(entry.cardId) ?? 0;
    if (t >= readyAt) {
      fireWeaponCard(run, entry, stats, constants, inputState, triggerBudget);
      const finalCd = computeFinalCooldown(baseCd, stats.cooldownPct, constants.minCardCooldown);
      run.activeWeaponsCooldowns.set(entry.cardId, t + finalCd);
    }
  }

  const survivors = [];
  for (const p of run.friendlyProjectiles) {
    if (t >= p.expireAt || p.pierce <= 0) continue;

    if (p.homing) {
      const target = findNearestTarget(run, p.x, p.y, 450, p.hitIds);
      if (target) {
        const ang = Math.atan2(target.y - p.y, target.x - p.x);
        p.vx = Math.cos(ang) * p.speed;
        p.vy = Math.sin(ang) * p.speed;
      }
    } else if (p.boomerang && !p.returning && p.traveled >= p.maxRange * 0.5) {
      p.returning = true;
      p.hitIds.clear();
    } else if (p.boomerang && p.returning) {
      const ang = Math.atan2(run.player.y - p.y, run.player.x - p.x);
      p.vx = Math.cos(ang) * (p.speed * 1.25);
      p.vy = Math.sin(ang) * (p.speed * 1.25);
      if (Math.hypot(run.player.x - p.x, run.player.y - p.y) < 22) continue;
    }

    const dx = p.vx * dt;
    const dy = p.vy * dt;
    p.x += dx;
    p.y += dy;
    p.traveled += Math.hypot(dx, dy);

    if (p.ricochet) {
      const halfW = (constants.cameraWidth ?? 1600) * 0.48;
      const halfH = (constants.cameraHeight ?? 900) * 0.48;
      if (p.x > run.player.x + halfW) {
        p.x = run.player.x + halfW;
        p.vx = -Math.abs(p.vx);
      } else if (p.x < run.player.x - halfW) {
        p.x = run.player.x - halfW;
        p.vx = Math.abs(p.vx);
      }
      if (p.y > run.player.y + halfH) {
        p.y = run.player.y + halfH;
        p.vy = -Math.abs(p.vy);
      } else if (p.y < run.player.y - halfH) {
        p.y = run.player.y - halfH;
        p.vy = Math.abs(p.vy);
      }
    } else if (!p.boomerang && p.traveled > p.maxRange) {
      continue;
    }

    forEachTargetInRange(run, p.x, p.y, p.radius + DEFAULT_TARGET_HIT_RADIUS, (target) => {
      if (p.pierce <= 0 || p.hitIds.has(target.id)) return;
      p.hitIds.add(target.id);
      applyDamageToTarget(run, target, p.damage, p.isCrit, stats);
      p.pierce -= 1;
    }, DEFAULT_TARGET_HIT_RADIUS);

    if (p.pierce > 0) {
      survivors.push(p);
    }
  }
  run.friendlyProjectiles = survivors;

  const activeZones = [];
  for (const z of run.zones) {
    if (t >= z.expireAt) continue;
    if (z.followPlayer) {
      z.x = run.player.x;
      z.y = run.player.y;
    }
    if (t >= z.nextTickAt) {
      z.nextTickAt = t + z.tickInterval;
      forEachTargetInRange(run, z.x, z.y, z.radius, (target) => {
        applyDamageToTarget(run, target, z.damage, z.isCrit, stats);
        if (z.slowPct > 0) {
          target.slowUntil = Math.max(target.slowUntil ?? 0, t + z.tickInterval + 0.2);
          target.slowFactor = Math.max(target.slowFactor ?? 0, z.slowPct);
        }
      });
    }
    activeZones.push(z);
  }
  run.zones = activeZones;
}
