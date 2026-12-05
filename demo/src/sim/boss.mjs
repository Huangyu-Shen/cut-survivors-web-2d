import { pushFxEvent } from './enemy-settle.mjs';
import { enterBossPhase } from './state.mjs';
import { queuePlayerHit } from './player.mjs';
import { bossCarriedCuts } from './cut.mjs';

/**
 * Spawn the current layer BOSS with snapshot-locked cut moves, layer signature moves, and safety caps.
 */
export function spawnLayerBoss(run, { enemiesData, layersData, constants }) {
  const layerDef = layersData.layers[run.layerIndex - 1] || layersData.layers[0];
  const bossDef = enemiesData.bosses.find((b) => b.layerIndex === run.layerIndex) || enemiesData.bosses[0];

  const baseHp = constants.bossBaseHp || 1800;
  const maxHp = Math.round(baseHp * (layerDef.bossHpMult || 1));
  const baseDmg = Math.round((constants.bossBaseDmg || 20) * (layerDef.bossDmgMult || 1));

  const carriedCuts = bossCarriedCuts(run, constants);
  const cutMoves = carriedCuts.map((cut) => ({
    id: `cut_${cut.cutIndex}_${cut.cardId}`,
    cardId: cut.cardId,
    cutIndex: cut.cutIndex,
    nameZh: cut.nameZh,
    decayMult: cut.decayMult,
    prototype: cut.bossSpec?.prototype || 'projectile',
    params: { ...(cut.bossSpec?.params || {}) },
    nextReadyAt: run.clock.t + 1.0,
  }));

  const signatureMoves = (bossDef.signatureMoves || []).map((m) => ({
    id: m.id,
    cardId: null,
    cutIndex: null,
    nameZh: m.nameZh,
    decayMult: 1.0,
    prototype: m.prototype,
    params: { ...(m.params || {}) },
    nextReadyAt: run.clock.t + 0.8,
  }));

  const ang = run.rng.range(0, Math.PI * 2);
  const spawnX = run.player.x + Math.cos(ang) * 320;
  const spawnY = run.player.y + Math.sin(ang) * 260;

  run.boss = {
    id: bossDef.id,
    nameZh: bossDef.nameZh,
    shape: bossDef.shape,
    look: bossDef.look,
    x: spawnX,
    y: spawnY,
    hp: maxHp,
    maxHp,
    shield: 0,
    speed: constants.bossSpeed || 40,
    baseDamage: baseDmg,
    radius: bossDef.radius || 36,
    castGapSec: layerDef.bossCastGapSec || 1.5,
    summonedAtLayerT: run.clock.layerT,
    moves: [...signatureMoves, ...cutMoves],
    carriedCuts,
    nextCastAt: run.clock.t + 1.1,
    activeCast: null,
    activeHazards: [],
    activeCutMoveId: null,
    activeCutIndex: null,
    stanceIndex: 0,
    nextStanceAt: run.clock.t + (constants.bossStanceCycleSec ?? 6.0),
    hitFlashUntil: -1,
    slowUntil: -1,
    slowFactor: 0,
  };

  run.merchant = null;
  enterBossPhase(run);
  return run.boss;
}

/**
 * Step BOSS movement, scheduled attack telegraphing/execution, sub-object limit deferral, and hazards.
 */
export function stepBoss(run, dt, constants) {
  const b = run.boss;
  if (!b || b.hp <= 0) return;

  const t = run.clock.t;
  const px = run.player.x;
  const py = run.player.y;
  const dx = px - b.x;
  const dy = py - b.y;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;

  const hasThreeState = b.moves.some((m) => m.params?.threeStateStance);
  const stanceCycleSec = constants.bossStanceCycleSec ?? 6.0;
  if (hasThreeState && t >= b.nextStanceAt) {
    b.stanceIndex = (b.stanceIndex + 1) % 3;
    b.nextStanceAt = t + stanceCycleSec;
  }

  const stanceSpeedMult = hasThreeState && b.stanceIndex === 0 ? (constants.bossStanceSpeedMult ?? 1.12) : 1.0;
  const slowMult = t < b.slowUntil ? 1 - Math.min(0.5, b.slowFactor || 0) : 1;
  b.x += ux * b.speed * stanceSpeedMult * slowMult * dt;
  b.y += uy * b.speed * stanceSpeedMult * slowMult * dt;

  if (dist <= b.radius + run.player.hitRadius) {
    queuePlayerHit(run.player, {
      rawDamage: b.baseDamage,
      killer: b.nameZh,
      damageSource: 'contact',
      sourceCard: null,
      cutIndex: null,
    });
  }

  if (b.activeCast && t >= b.activeCast.fireAt) {
    const move = b.activeCast.move;
    const neededSubs = move.params?.sub_per_attack ?? move.params?.count ?? 2;
    const activeSubTotal = run.enemyProjectiles.length + b.activeHazards.length;
    const cap = constants.bossSubTotalMax || 20;

    if (activeSubTotal + neededSubs > cap) {
      b.activeCast.fireAt = t + (constants.bossSubDeferSec ?? 0.35);
    } else {
      executeBossMove(run, b, move, b.activeCast.targetX, b.activeCast.targetY, constants);
      b.activeCast = null;
      b.activeCutMoveId = null;
      b.activeCutIndex = null;
      // #14: Use per-move cooldown if specified, else fall back to default cast gap.
      const moveCooldown = move.params?.cooldown ?? b.castGapSec;
      b.nextCastAt = t + moveCooldown;
    }
  } else if (!b.activeCast && t >= b.nextCastAt && b.moves.length > 0) {
    const move = b.moves.shift();
    b.moves.push(move);
    const warningSec = Math.max(constants.minBossWarningSec || 0.6, move.params?.warning || 0.8);
    b.activeCast = {
      move,
      startedAt: t,
      fireAt: t + warningSec,
      targetX: px,
      targetY: py,
    };
    b.activeCutMoveId = move.cardId;
    b.activeCutIndex = move.cutIndex;
  }

  const remainingHazards = [];
  for (const h of b.activeHazards) {
    if (t >= h.expireAt) continue;
    if (t >= h.nextTickAt) {
      h.nextTickAt = t + (h.tickInterval || 0.5);
      if (Math.hypot(px - h.x, py - h.y) <= h.radius + run.player.hitRadius) {
        queuePlayerHit(run.player, { rawDamage: h.damage, ...bossDamageMeta(b, h) });
      }
    }
    remainingHazards.push(h);
  }
  b.activeHazards = remainingHazards;
}

/**
 * Where a dash toward the target would put the BOSS, and the body radius it hits with.
 * The simulation and the warning drawing share this.
 */
export function bossDashLanding(boss, targetX, targetY, constants = {}) {
  const ang = Math.atan2(targetY - boss.y, targetX - boss.x);
  const jumpDist = constants.bossDashJumpDist ?? 140;
  return { x: boss.x + Math.cos(ang) * jumpDist, y: boss.y + Math.sin(ang) * jumpDist, radius: boss.radius };
}

/**
 * Flight angles of a BOSS volley aimed at baseAng. The simulation and the warning drawing share this.
 */
export function bossVolleyAngles(move, baseAng, constants = {}) {
  const p = move.params || {};
  const count = Math.min(constants.maxBossSubPerAttack || 5, Math.max(1, p.count || 3));
  const spreadRad = ((p.spread_deg || 40) * Math.PI) / 180;
  return Array.from({ length: count }, (_, i) => (p.spread_deg >= 360
    ? (Math.PI * 2 * i) / count
    : baseAng + (count === 1 ? 0 : (i - (count - 1) / 2) * (spreadRad / Math.max(1, count - 1)))));
}

function bossDamageMeta(boss, source) {
  return {
    killer: boss.nameZh,
    damageSource: source.cardId ? 'boss_cut_move' : 'boss_signature_move',
    sourceCard: source.cardId,
    cutIndex: source.cutIndex,
  };
}

function executeBossMove(run, boss, move, targetX, targetY, constants = {}) {
  const t = run.clock.t;
  const p = move.params || {};
  const cutMult = move.cardId ? constants.bossCutMoveDmgMult ?? 0.8 : 1;
  const dmg = Math.max(4, Math.round(boss.baseDamage * (p.damage_mult ?? 0.9) * (move.decayMult ?? 1.0) * cutMult));
  const proto = move.prototype;
  const baseAng = Math.atan2(targetY - boss.y, targetX - boss.x);
  const meta = bossDamageMeta(boss, move);

  if (proto === 'projectile' || proto === 'trigger') {
    const speed = p.speed || 220;
    const angles = bossVolleyAngles(move, baseAng, constants);
    for (let i = 0; i < angles.length; i++) {
      const ang = angles[i];
      run.enemyProjectiles.push({
        id: `bp_${move.id}_${Math.floor(t * 100)}_${i}`,
        x: boss.x,
        y: boss.y,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        damage: dmg,
        radius: p.radius || 10,
        expireAt: t + ((p.range || 600) / Math.max(80, speed)),
        ...meta,
      });
    }
    return;
  }

  if (proto === 'dash') {
    const landing = bossDashLanding(boss, targetX, targetY, constants);
    boss.x = landing.x;
    boss.y = landing.y;
    pushFxEvent(run, { kind: 'blast', x: landing.x, y: landing.y, radius: landing.radius });
    if (Math.hypot(run.player.x - boss.x, run.player.y - boss.y) <= landing.radius + run.player.hitRadius) {
      queuePlayerHit(run.player, { rawDamage: dmg, ...meta });
    }
    return;
  }

  if (proto === 'debuff') {
    if (p.shield_gain) {
      const cappedGain = Math.round(p.shield_gain * (move.decayMult || 1));
      boss.shield = Math.min(boss.maxHp * 2, boss.shield + cappedGain);
    }
    if (p.heal_amount) boss.hp = Math.min(boss.maxHp, boss.hp + Math.round(p.heal_amount * (move.decayMult || 1)));
    return;
  }

  pushFxEvent(run, { kind: 'blast', x: targetX, y: targetY, radius: p.radius || 70 });
  boss.activeHazards.push({
    x: targetX,
    y: targetY,
    radius: p.radius || 70,
    damage: dmg,
    cardId: move.cardId,
    cutIndex: move.cutIndex,
    tickInterval: p.tick_interval || 0.5,
    nextTickAt: t,
    expireAt: t + (p.duration || 1.8),
  });
}
