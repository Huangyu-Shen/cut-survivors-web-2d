// ---- Accessor helpers: future validation hooks for collection mutations ----
export function addEnemy(run, enemy) { run.enemies.push(enemy); }
export function removeEnemyAt(run, index) { run.enemies.splice(index, 1); }
export function setEnemies(run, list) { run.enemies = list; }
export function addOwnedCard(run, entry) { run.ownedCards.set(entry.card.id, entry); }
export function removeOwnedCard(run, cardId) { run.ownedCards.delete(cardId); }

/**
 * Compute aggregate runtime attributes from character base stats, passive levels, and global constants.
 */
export function computeAttributes(baseStats, ownedCardsList = [], constants, extraBuffs = {}) {
  const stats = {
    maxHpBase: baseStats.maxHp ?? 100,
    maxHpPct: 0,
    maxHpFlat: 0,
    speed: baseStats.speed ?? 200,
    speedPct: 0,
    armor: baseStats.armor ?? 0,
    mightPct: baseStats.mightPct ?? 0,
    cooldownPct: baseStats.cooldownPct ?? 0,
    areaPct: baseStats.areaPct ?? 0,
    projSpeedPct: 0,
    durationPct: 0,
    amountBonus: 0,
    critChance: 0.05,
    critMult: 1.5,
    luckPct: 0,
    cursePct: 0,
    growthPct: 0,
    magnetPct: baseStats.pickupPct ?? 0,
    evasionPct: 0,
    regenPerSec: 0,
    shieldMax: 0,
    invulnBonusSec: 0,
    damageTakenMult: baseStats.damageTakenMult ?? 1.0,
    goldPct: 0,
    rewardPct: 0,
    lifestealPct: 0,
    healOnKill: 0,
    slowAuraPct: 0,
    slowAuraRadius: 0,
  };

  for (const owned of ownedCardsList) {
    if (!owned || owned.level <= 0 || !owned.card) continue;
    const ms = resolveMilestoneAtLevel(owned.card.playerSpec?.milestones, owned.level);
    if (!ms) continue;

    stats.mightPct += (ms.might_pct ?? 0) + (ms.damage_pct ?? 0);
    stats.cooldownPct += (ms.cooldown_pct ?? 0) + (ms.haste_pct ?? 0);
    stats.areaPct += ms.area_pct ?? 0;
    stats.projSpeedPct += ms.proj_speed_pct ?? 0;
    stats.durationPct += ms.duration_pct ?? 0;
    stats.amountBonus += ms.amount_bonus ?? 0;
    stats.critChance += ms.crit_chance ?? 0;
    stats.critMult += ms.crit_mult ?? 0;
    stats.luckPct += ms.luck_pct ?? 0;
    stats.cursePct += ms.curse_pct ?? 0;
    stats.growthPct += ms.growth_pct ?? 0;
    stats.magnetPct += ms.magnet_pct ?? 0;
    stats.speedPct += ms.speed_pct ?? 0;
    stats.maxHpPct += ms.max_hp_pct ?? 0;
    stats.maxHpFlat += ms.max_hp_flat ?? 0;
    stats.regenPerSec += ms.regen_per_sec ?? 0;
    stats.armor += (ms.armor_flat ?? 0) + (ms.armor_bonus ?? 0);
    stats.shieldMax += ms.shield_max ?? 0;
    stats.invulnBonusSec += ms.invuln_bonus_sec ?? 0;
    stats.evasionPct += (ms.evasion_pct ?? 0) + (ms.evasion_bonus ?? 0);
    stats.goldPct += ms.gold_pct ?? 0;
    stats.rewardPct += ms.reward_pct ?? 0;
    stats.healOnKill += ms.heal_on_kill ?? 0;
    stats.lifestealPct += ms.lifesteal_pct ?? 0;
    if (ms.slow_aura_pct) {
      stats.slowAuraPct = Math.max(stats.slowAuraPct, ms.slow_aura_pct);
      stats.slowAuraRadius = Math.max(stats.slowAuraRadius, ms.slow_aura_radius ?? 135);
    }
  }

  stats.mightPct += extraBuffs.mightPct ?? 0;
  stats.cooldownPct += extraBuffs.cooldownPct ?? 0;
  stats.speedPct += extraBuffs.speedPct ?? 0;
  stats.maxHpPct += extraBuffs.maxHpPct ?? 0;
  stats.maxHpFlat += extraBuffs.maxHpFlat ?? 0;
  stats.shieldMax += extraBuffs.shieldFlat ?? 0;
  stats.armor += extraBuffs.armorFlat ?? 0;
  stats.evasionPct = Math.min(0.75, stats.evasionPct + (extraBuffs.evasionPct ?? 0));

  stats.effectiveMaxHp = Math.max(
    1,
    Math.round((stats.maxHpBase + stats.maxHpFlat) * (1 + stats.maxHpPct))
  );
  stats.effectiveSpeed = Math.max(40, stats.speed * (1 + stats.speedPct));
  stats.pickupRadius = constants.pickupBaseRadius * (1 + stats.magnetPct);
  return stats;
}

const MILESTONE_CACHE = new WeakMap();

/**
 * Resolve interpolated/stepped milestone parameters for a card level 1..5.
 */
export function resolveMilestoneAtLevel(milestones, level) {
  if (!Array.isArray(milestones) || milestones.length === 0) return null;
  let perLevel = MILESTONE_CACHE.get(milestones);
  if (!perLevel) {
    perLevel = new Map();
    MILESTONE_CACHE.set(milestones, perLevel);
  }
  const cached = perLevel.get(level);
  if (cached) return cached;

  let chosen = milestones[0];
  for (const ms of milestones) {
    if (ms.level <= level) {
      chosen = ms;
    }
  }
  let resolved = chosen;
  if (level > chosen.level && milestones.length > 1) {
    const next = milestones.find((m) => m.level > level);
    if (next) {
      const span = next.level - chosen.level;
      const ratio = (level - chosen.level) / span;
      const blended = { ...chosen, level };
      for (const [k, v] of Object.entries(next)) {
        if (k === 'level' || typeof v !== 'number') continue;
        const prevVal = typeof chosen[k] === 'number' ? chosen[k] : 0;
        blended[k] = prevVal + (v - prevVal) * ratio;
      }
      resolved = blended;
    }
  }
  perLevel.set(level, resolved);
  return resolved;
}

/**
 * Core damage formula: reduce raw damage by armor, aura mitigation, and shield absorption.
 * Returns total reduced (pre-shield), shield absorbed, and final HP damage.
 */
export function computeReducedDamage({ rawDamage, armor = 0, auraReduction = 1, shield = 0 }) {
  if (!(rawDamage > 0)) return { shieldAbsorbed: 0, hpDamage: 0, totalReduced: 0 };
  const reduced = Math.max(1, Math.floor((rawDamage - armor) * auraReduction));
  let shieldAbsorbed = 0;
  let hpDamage = reduced;
  if (shield > 0) {
    shieldAbsorbed = Math.min(shield, hpDamage);
    hpDamage -= shieldAbsorbed;
  }
  return { shieldAbsorbed, hpDamage, totalReduced: reduced };
}

/**
 * Compute post-armor damage floored after vulnerability multiplier, minimum 1 for positive hits.
 * Delegates core reduction to computeReducedDamage, then applies damageTakenMult.
 */
export function computeDamage({ rawDamage, armor = 0, damageTakenMult = 1.0 }) {
  if (!(rawDamage > 0)) return 0;
  const { totalReduced } = computeReducedDamage({ rawDamage, armor, auraReduction: 1 });
  return Math.max(1, Math.floor(totalReduced * damageTakenMult));
}

/**
 * Compute final skill cooldown floored at configured minCardCooldown.
 */
export function computeFinalCooldown(baseCooldown, cooldownPct = 0, minCooldown = 0.15) {
  const clampedPct = Math.min(0.75, Math.max(-0.5, cooldownPct));
  return Math.max(minCooldown, baseCooldown * (1 - clampedPct));
}
