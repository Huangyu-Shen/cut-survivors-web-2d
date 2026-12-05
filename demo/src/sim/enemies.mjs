import { queuePlayerHit } from './player.mjs';
import { spawnXpOrb, spawnGoldDrop, maybeSpawnItemDrop } from './pickups.mjs';
import { settleKilledEnemy, pushFxEvent } from './enemy-settle.mjs';
import { setEnemies } from './attributes.mjs';

/**
 * Create a runtime enemy entity scaled by the active layer multipliers.
 */
export function spawnEnemyFromDef(
  def,
  layerDef,
  { x, y, idx = 0, isElite = false, isBossAdd = false, eliteCuts = [], eliteScale = 0.3 }
) {
  const hpMult = layerDef?.hpMult ?? 1;
  const dmgMult = layerDef?.dmgMult ?? 1;
  const maxHp = Math.max(1, Math.round(def.hp * hpMult));
  return {
    id: `${def.id}_${idx}`,
    defId: def.id,
    nameZh: def.nameZh,
    x,
    y,
    vx: 0,
    vy: 0,
    hp: maxHp,
    maxHp,
    speed: def.speed,
    damage: Math.max(1, Math.round(def.damage * dmgMult)),
    armor: def.armor ?? 0,
    radius: def.radius ?? 14,
    xp: isBossAdd ? 0 : def.xp,
    gold: isBossAdd ? 0 : def.gold,
    behavior: def.behavior ?? 'chase',
    shape: def.shape ?? 'triangle',
    colorRole: def.colorRole ?? 'enemyNormal',
    look: def.look,
    isElite,
    isBossAdd,
    isSplitChild: false,
    splitCount: def.splitCount ?? 0,
    splitChild: def.splitChild ?? null,
    fireRangePx: def.fireRangePx ?? 0,
    stopRangePx: def.stopRangePx ?? 0,
    projSpeed: def.projSpeed ?? 200,
    projFlightSec: def.projFlightSec ?? 2.0,
    cooldownSec: def.cooldownSec ?? 1.5,
    nextAttackAt: 0,
    triggerRangePx: def.triggerRangePx ?? 240,
    windupSec: def.windupSec ?? 0.7,
    dashSec: def.dashSec ?? 0.55,
    dashSpeed: def.dashSpeed ?? 260,
    dashState: 'chase',
    stateUntil: 0,
    dashDir: { x: 1, y: 0 },
    auraRadiusPx: def.auraRadiusPx ?? 0,
    auraDamageReduction: def.auraDamageReduction ?? 0,
    auraReduction: 0,
    armRangePx: def.armRangePx ?? 50,
    fuseSec: def.fuseSec ?? 0.65,
    blastRadiusPx: def.blastRadiusPx ?? 80,
    armedUntil: 0,
    eliteCuts: isElite ? eliteCuts : [],
    eliteScale,
    hitFlashUntil: -1,
    slowUntil: -1,
    slowFactor: 0,
  };
}

function handleEnemyDeath(run, e, constants, nextEnemies, { layerDef = null, stats = null } = {}) {
  // #3 Delegate to the shared settleKilledEnemy function (no-import callback file).
  settleKilledEnemy({
    run, e, constants, nextEnemies, layerDef, stats,
    spawnEnemyFromDef, spawnXpOrb, spawnGoldDrop, maybeSpawnItemDrop,
  });
}

function stepEnemyBehavior(run, e, t, dt, dist, ux, uy, spd) {
  if (e.behavior === 'volatile_detonate') {
    if (e.armedUntil > 0) {
      if (t >= e.armedUntil) {
        pushFxEvent(run, { kind: 'blast', x: e.x, y: e.y, radius: e.blastRadiusPx ?? 82 });
        if (dist <= (e.blastRadiusPx ?? 82)) {
          queuePlayerHit(run.player, {
            rawDamage: e.damage,
            killer: e.nameZh,
            damageSource: 'explosion',
            sourceCard: null,
            cutIndex: null,
          });
        }
        e.hp = 0;
        return false;
      }
      return true;
    }
    if (dist <= (e.armRangePx ?? 52)) {
      e.armedUntil = t + (e.fuseSec ?? 0.65);
    } else {
      e.x += ux * spd * dt;
      e.y += uy * spd * dt;
    }
    return true;
  }

  if (e.behavior === 'telegraph_dash') {
    if (e.dashState === 'windup') {
      if (t >= e.stateUntil) {
        e.dashState = 'dash';
        e.stateUntil = t + e.dashSec;
      }
      return true;
    }
    if (e.dashState === 'dash') {
      e.x += e.dashDir.x * e.dashSpeed * dt;
      e.y += e.dashDir.y * e.dashSpeed * dt;
      if (t >= e.stateUntil) {
        e.dashState = 'chase';
        e.nextAttackAt = t + e.cooldownSec;
      }
      return true;
    }
    e.x += ux * spd * dt;
    e.y += uy * spd * dt;
    if (dist <= e.triggerRangePx && t >= e.nextAttackAt) {
      e.dashState = 'windup';
      e.stateUntil = t + e.windupSec;
      e.dashDir = { x: ux, y: uy };
    }
    return true;
  }

  if (e.behavior === 'ranged') {
    if (dist > e.stopRangePx) {
      e.x += ux * spd * dt;
      e.y += uy * spd * dt;
    }
    if (dist <= e.fireRangePx && t >= e.nextAttackAt) {
      e.nextAttackAt = t + e.cooldownSec;
      run.enemyProjectiles.push({
        id: `ep_${e.id}_${Math.floor(t * 100)}`,
        x: e.x,
        y: e.y,
        vx: ux * e.projSpeed,
        vy: uy * e.projSpeed,
        damage: e.damage,
        radius: 7,
        expireAt: t + e.projFlightSec,
        killer: e.nameZh,
        damageSource: 'projectile',
        sourceCard: null,
        cutIndex: null,
      });
    }
    return true;
  }

  e.x += ux * spd * dt;
  e.y += uy * spd * dt;
  return true;
}

/**
 * Step all normal & elite enemy AI, guardian auras, deaths, and hostile projectiles.
 */
export function stepEnemies(run, dt, constants, { layerDef = null, enemiesData = null, stats = null } = {}) {
  const t = run.clock.t;
  const px = run.player.x;
  const py = run.player.y;
  const eliteCfg = enemiesData?.elite || {};
  const eliteCutCooldown = eliteCfg.cutCooldownSec ?? 3.2;
  const eliteCutSpeed = eliteCfg.cutProjSpeed ?? 200;
  const eliteCutRadius = eliteCfg.cutProjRadius ?? 8;
  const eliteCutLife = eliteCfg.cutProjLifetimeSec ?? 2.2;

  const guardians = [];
  for (const e of run.enemies) {
    if (e.hp > 0 && e.behavior === 'mitigation_aura') guardians.push(e);
  }
  if (guardians.length > 0) {
    for (const e of run.enemies) {
      e.auraReduction = 0;
      if (e.hp <= 0 || e.behavior === 'mitigation_aura') continue;
      for (const g of guardians) {
        const dx = e.x - g.x;
        const dy = e.y - g.y;
        const r = g.auraRadiusPx ?? 160;
        if (dx * dx + dy * dy <= r * r) {
          e.auraReduction = Math.max(e.auraReduction, g.auraDamageReduction ?? 0.25);
        }
      }
    }
  }

  const nextEnemies = [];
  const marginDist = (constants.cameraWidth ?? 1600) * 0.35 + (constants.offscreenSpawnMargin ?? 60);

  for (const e of run.enemies) {
    if (guardians.length === 0) e.auraReduction = 0;
    if (e.hp <= 0) {
      handleEnemyDeath(run, e, constants, nextEnemies, { layerDef, stats });
      continue;
    }

    const dx = px - e.x;
    const dy = py - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;

    if (dist > (constants.enemyRepositionDist ?? 1100)) {
      const ang = run.rng.range(0, Math.PI * 2);
      e.x = px + Math.cos(ang) * marginDist;
      e.y = py + Math.sin(ang) * marginDist;
    }

    const slowMult = t < e.slowUntil ? 1 - Math.min(0.75, e.slowFactor ?? 0) : 1;
    const spd = e.speed * slowMult;
    if (!stepEnemyBehavior(run, e, t, dt, dist, ux, uy, spd)) {
      continue;
    }

    if (e.isElite && e.eliteCuts?.length > 0 && t >= e.nextAttackAt) {
      e.nextAttackAt = t + eliteCutCooldown;
      const cutEntry = e.eliteCuts[Math.floor(t) % e.eliteCuts.length];
      run.enemyProjectiles.push({
        id: `el_${e.id}_${Math.floor(t * 100)}`,
        x: e.x,
        y: e.y,
        vx: ux * eliteCutSpeed,
        vy: uy * eliteCutSpeed,
        damage: Math.max(4, Math.round(e.damage * (e.eliteScale ?? 0.3))),
        radius: eliteCutRadius,
        expireAt: t + eliteCutLife,
        killer: e.nameZh,
        damageSource: 'elite_cut_move',
        sourceCard: cutEntry.cardId,
        cutIndex: cutEntry.cutIndex,
      });
    }

    if (dist <= e.radius + run.player.hitRadius) {
      queuePlayerHit(run.player, {
        rawDamage: e.damage,
        killer: e.nameZh,
        damageSource: 'contact',
        sourceCard: null,
        cutIndex: null,
      });
    }

    nextEnemies.push(e);
  }

  setEnemies(run, nextEnemies);

  const activeProj = [];
  for (const p of run.enemyProjectiles) {
    if (t >= p.expireAt) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (Math.hypot(p.x - px, p.y - py) <= p.radius + run.player.hitRadius) {
      queuePlayerHit(run.player, {
        rawDamage: p.damage,
        killer: p.killer,
        damageSource: p.damageSource,
        sourceCard: p.sourceCard,
        cutIndex: p.cutIndex,
      });
      continue;
    }
    activeProj.push(p);
  }
  run.enemyProjectiles = activeProj;
}
