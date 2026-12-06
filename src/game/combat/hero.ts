// Hero damage + loot drops.
//
// Part of stepRun's consume phase, AFTER card damage (applyShots) and AFTER
// cleanupDead records kills. This ordering is required by Rule 3 of
// Architecture Principles: every step must be spawn→move→produce→consume→cleanup+record
// with no cross-phase.

import type { Player } from '../player';
import type { EnemyRuntime } from '../enemies/runtime';
import { addXp, type Run } from '../world/run';

// --- Hero damage ---

/** Base invulnerability window after a hit, in seconds. Tunable later. */
const INVULN_TIME = 1.2;
/** Hero hit radius for collision detection (enemy.radius + heroRadius). */
const HERO_RADIUS = 14;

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
      hurtHero(run.player, e.damage);
      if (run.player.hp <= 0) return; // dead — stop iterating
    }
  }
}

// --- Loot from kills ---

/** Base XP / gold per kill, scaled by layer curve and run.level.
 *  TODO: move these constants to content/enemies.json as per Rule 1 (no hard-coded gameplay values).
 *  Currently a placeholder — enemy gold/xp fields exist on EnemyDef in design. */
const BASE_XP_PER_KILL = 8;
const BASE_GOLD_PER_KILL = 2;

/** Processes all kills recorded this step: grants xp (with level-ups) and gold.
 *  Call AFTER cleanupDead (which fills killsThisStep) and BEFORE clearing it. */
export function grantKillRewards(run: Run): number {
  const kills = run.enemies.killsThisStep.length;
  if (kills === 0) return 0;
  // Scale by level multiplier + run time (harder enemies over time).
  const xpGain = Math.round(BASE_XP_PER_KILL * kills * (1 + run.level * 0.15));
  const goldGain = Math.round(BASE_GOLD_PER_KILL * kills * (1 + run.level * 0.08));
  run.gold += goldGain;
  const ups = addXp(run, xpGain);
  return ups;
}
