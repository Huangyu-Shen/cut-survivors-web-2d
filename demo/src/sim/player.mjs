import { computeDamage } from './attributes.mjs';

/**
 * Create the player entity from character config and global constants.
 */
export function createPlayer(charDef, constants) {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    hp: charDef.maxHp,
    maxHp: charDef.maxHp,
    shield: 0,
    level: 1,
    xp: 0,
    xpNext: Math.round(constants.xpCurve?.base || 40),
    hitRadius: charDef.hitRadius || 11,
    visualRadius: charDef.visualRadius || 15,
    shape: charDef.shape || 'blade_chevron',
    look: charDef.look,
    baseStats: {
      maxHp: charDef.maxHp,
      speed: charDef.speed,
      armor: charDef.armor || 0,
      mightPct: charDef.mightPct || 0,
      cooldownPct: charDef.cooldownPct || 0,
      areaPct: charDef.areaPct || 0,
      pickupPct: charDef.pickupPct || 0,
      damageTakenMult: charDef.damageTakenMult ?? 1.0,
    },
    postHitInvulnUntil: -1,
    hitFlashUntil: -1,
    pendingHits: [],
    lastHitInfo: null,
    movedOnce: false,
  };
}

/**
 * Advance player position by normalized direction vector and current movement speed.
 */
export function movePlayer(player, moveVec, dt, stats) {
  if (!moveVec || (moveVec.x === 0 && moveVec.y === 0)) {
    player.vx = 0;
    player.vy = 0;
    return false;
  }
  const spd = stats?.effectiveSpeed ?? player.baseStats.speed;
  player.vx = moveVec.x * spd;
  player.vy = moveVec.y * spd;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.movedOnce = true;
  return true;
}

/**
 * Queue a hostile hit for end-of-tick single-max-hit resolution.
 */
export function queuePlayerHit(player, hitInfo) {
  if (!hitInfo || !(hitInfo.rawDamage > 0)) return;
  player.pendingHits.push(hitInfo);
}

/**
 * Resolve at most the single largest queued hit in this physics tick, respecting i-frames, evasion, and shield.
 */
export function resolvePlayerHits(player, t, stats, rng, constants = { playerPostHitInvulnSec: 0.6 }) {
  if (player.pendingHits.length === 0) {
    return { damageApplied: 0, dodged: false, tookDamage: false, hitInfo: null };
  }

  let maxHit = player.pendingHits[0];
  for (let i = 1; i < player.pendingHits.length; i++) {
    if (player.pendingHits[i].rawDamage > maxHit.rawDamage) {
      maxHit = player.pendingHits[i];
    }
  }
  player.pendingHits.length = 0;

  if (t < player.postHitInvulnUntil) {
    return { damageApplied: 0, dodged: false, tookDamage: false, hitInfo: null };
  }

  if (stats.evasionPct > 0 && rng && rng.next() < stats.evasionPct) {
    player.postHitInvulnUntil = t + (constants.playerEvasionInvulnSec ?? 0.25);
    return { damageApplied: 0, dodged: true, tookDamage: false, hitInfo: maxHit };
  }

  const finalDmg = computeDamage({
    rawDamage: maxHit.rawDamage,
    armor: stats.armor || 0,
    damageTakenMult: stats.damageTakenMult ?? 1.0,
  });

  let remaining = finalDmg;
  let shieldBroken = false;
  if (player.shield > 0) {
    const absorbed = Math.min(player.shield, remaining);
    player.shield -= absorbed;
    remaining -= absorbed;
    if (player.shield <= 0) {
      shieldBroken = true;
    }
  }

  const tookDamage = remaining > 0;
  player.hp = Math.max(0, player.hp - remaining);
  player.lastHitInfo = maxHit;
  player.postHitInvulnUntil = t + (constants.playerPostHitInvulnSec || 0.6) + (stats.invulnBonusSec || 0);
  player.hitFlashUntil = t + 0.14;

  return {
    damageApplied: finalDmg,
    hpDamage: remaining,
    shieldBroken,
    dodged: false,
    tookDamage,
    hitInfo: maxHit,
  };
}
