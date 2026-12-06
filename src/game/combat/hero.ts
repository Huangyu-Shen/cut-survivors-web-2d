// Hero damage + loot drops.
//
// Part of stepRun's consume phase, AFTER card damage (applyShots) and AFTER
// cleanupDead records kills. This ordering is required by Rule 3 of
// Architecture Principles: every step must be spawn→move→produce→consume→cleanup+record
// with no cross-phase.

import type { Player } from '../player';
import type { EnemyRuntime } from '../enemies/runtime';
import type { LootTuning } from '../../content';
import { addXp, layerTime, type Run } from '../world/run';

// --- Hero damage ---

/** Base invulnerability window after a hit, in seconds. Tunable later. */
const INVULN_TIME = 1.2;
/** Hero hit radius for collision detection (enemy.radius + heroRadius). */
export const HERO_RADIUS = 14;

/** Returns true if the hero is currently invulnerable. */
export function isInvulnerable(player: Player): boolean {
  return player.safeFor > 0;
}

/** Hits the hero for `damage` points, respecting shield → armor → invuln gate.
 *  Returns the actual hp damage dealt (0 if invulnerable or fully shielded).
 *  Does NOT tick safeFor — caller handles dt. */
export function hurtHero(player: Player, damage: number): { shield: number; hp: number } {
  if (!Number.isFinite(damage) || damage <= 0) return { shield: 0, hp: 0 };
  if (isInvulnerable(player)) return { shield: 0, hp: 0 };
  let dmg = damage;
  let shieldAbsorbed = 0;
  // Shield absorbs first, point-for-point.
  if (player.shield > 0) {
    shieldAbsorbed = Math.min(player.shield, dmg);
    player.shield -= shieldAbsorbed;
    dmg -= shieldAbsorbed;
  }
  let hpDmg = 0;
  if (dmg > 0) {
    // Armor reduces each hit. Floor at 1 so hero always takes at least 1 dmg
    // from a hit that gets through shield — armor is mitigation, not nullification.
    const reduced = Math.max(1, dmg - player.armor);
    hpDmg = Math.min(reduced, player.hp);
    player.hp -= hpDmg;
  }
  // Trigger invulnerability window.
  player.safeFor = INVULN_TIME;
  return { shield: shieldAbsorbed, hp: hpDmg };
}

/** Heals the passive regeneration share of max HP for this step (p_regen). */
export function regenHero(run: Run, dt: number): void {
  const rate = run.bonuses.regenPerSec;
  if (rate <= 0) return;
  run.player.hp = Math.min(run.player.maxHp, run.player.hp + run.player.maxHp * rate * dt);
}

/** Revives the hero on death while the loadout still has a charge (p_revive). */
export function tryRevive(run: Run): boolean {
  if (run.revivesUsed >= run.bonuses.reviveCount) return false;
  run.revivesUsed += 1;
  run.player.hp = Math.max(1, Math.round(run.player.maxHp * run.bonuses.reviveHpPercent));
  return true;
}

/** Grants a periodic invulnerability window from the loadout (p_invuln). */
export function tickPassiveInvuln(run: Run, dt: number): void {
  const { invulnPeriod, invulnDuration } = run.bonuses;
  if (invulnPeriod <= 0) return;
  run.invulnClock += dt;
  while (run.invulnClock >= invulnPeriod) {
    run.invulnClock -= invulnPeriod;
    run.player.safeFor = Math.max(run.player.safeFor, invulnDuration);
  }
}

/** Heals the lifesteal share of a hit the hero just landed (p_lifesteal). */
export function healFromDamage(run: Run, dealt: number): void {
  const share = run.bonuses.lifesteal;
  if (share <= 0 || dealt <= 0) return;
  run.player.hp = Math.min(run.player.maxHp, run.player.hp + dealt * share);
}

/** One incoming hit gated by invulnerability and the hero's dodge chance (p_evasion).
 *  Every enemy damage path goes through here so the dodge rule has one home. */
export interface HeroHit {
  dodged: boolean;
  shield: number;
  hp: number;
}

export function tryHurtHero(run: Run, damage: number): HeroHit {
  if (isInvulnerable(run.player)) return { dodged: false, shield: 0, hp: 0 };
  if (run.player.dodge > 0 && run.rng() < run.player.dodge) return { dodged: true, shield: 0, hp: 0 };
  return { dodged: false, ...hurtHero(run.player, damage) };
}

/** Collides all living enemies with the hero and applies contact damage.
 *  Invulnerability prevents multi-hit per step — invuln only resets once per
 *  hit, not per collider. */
export function enemyContactDamage(run: Run): void {
  if (isInvulnerable(run.player)) return;
  const pr = HERO_RADIUS;
  for (const e of run.enemies.enemies) {
    if (e.hp <= 0) continue;
    const dx = e.x - run.player.x;
    const dy = e.y - run.player.y;
    const r = e.radius + pr;
    if (dx * dx + dy * dy <= r * r) {
      tryHurtHero(run, e.damage);
      if (run.player.hp <= 0) return; // dead — stop iterating
    }
  }
}

// --- Loot from kills ---

/** The XP face value of a kill this far into the floor: linear between the tuning's key points. */
function xpFace(curve: LootTuning['xpTime'], t: number): number {
  if (t <= curve[0]![0]) return curve[0]![1];
  for (let i = 1; i < curve.length; i++) {
    const [t1, v1] = curve[i]!, [t0, v0] = curve[i - 1]!;
    if (t <= t1) return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
  }
  return curve[curve.length - 1]![1];
}

/** Processes all kills recorded this step: grants xp (with level-ups) and gold.
 *  Call AFTER cleanupDead (which fills killsThisStep) and BEFORE clearing it.
 *  Passive shares scale both rewards and count kills toward leftover summons. */
export function grantKillRewards(run: Run): number {
  const loot = run.loot;
  if (!loot || run.enemies.killsThisStep.length === 0) return 0;
  const face = xpFace(loot.xpTime, layerTime(run));
  const bonus = run.bonuses;
  let xp = 0;
  for (const kill of run.enemies.killsThisStep) {
    const def = run.enemyDefs.find(d => d.id === kill.kind);
    xp += face * (def?.xpFactor ?? 1);
    if (def?.goldAlways) run.gold += Math.round(loot.goldGuaranteed * (1 + bonus.goldBonus));
    else if (run.rng() < loot.goldChance) run.gold += Math.round(loot.goldAmount * (1 + bonus.goldBonus));
    if (bonus.enemiesPerSummon > 0) {
      run.leftoverKills += 1;
      while (run.leftoverKills >= bonus.enemiesPerSummon) {
        run.leftoverKills -= bonus.enemiesPerSummon;
        run.summonCredits += bonus.summonCount;
      }
    }
  }
  return addXp(run, Math.round(xp * (1 + bonus.xpBonus) * 100) / 100);
}
