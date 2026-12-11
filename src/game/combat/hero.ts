// Hero damage resolution, single-highest-hit queuing, and kill reward hooks.
import type { Player } from '../player';
import { spawnKillPickups } from '../loot/pickups';
import { queueSummonHit } from '../summons/damage';
import type { Run } from '../world/run';
import { EVT_BLOCK, EVT_DODGE, EVT_HERO_HURT, EVT_SHIELD_BREAK } from './events';
import { heroDamageTakenMultiplier } from './debuffs';
import { isAttachment } from '../enemies/runtime';

/** Returns true if the hero is currently invulnerable. */
export function isInvulnerable(player: Player): boolean {
  return player.safeFor > 0;
}

/** Hits the hero for `damage` points, respecting shield → armor → invuln gate.
 *  Caller supplies `invulnSeconds` from CombatTuning. */
export function hurtHero(player: Player, damage: number, invulnSeconds: number): { shield: number; hp: number } {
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
  player.safeFor = invulnSeconds;
  return { shield: shieldAbsorbed, hp: hpDmg };
}

/** Heals the passive regeneration share of max HP for this step (p_regen). */
export function regenHero(run: Run, dt: number): void {
  const rate = run.bonuses.regenPerSec;
  if (rate <= 0) return;
  run.player.hp = Math.min(run.player.maxHp, run.player.hp + run.player.maxHp * rate * dt);
}

/** Revives the hero on death while the loadout still has a charge (p_revive).
 *  Every level revives at full HP and grants `reviveInvulnSeconds` of
 *  invulnerability after the revive, so each level is strictly stronger (KTD6). */
export function tryRevive(run: Run): boolean {
  if (run.revivesUsed >= run.bonuses.reviveCount) return false;
  run.revivesUsed += 1;
  run.player.hp = Math.max(1, Math.round(run.player.maxHp * run.bonuses.reviveHpPercent));
  run.player.safeFor = Math.max(run.player.safeFor, run.bonuses.reviveInvuln);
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

/** One incoming hit gated by invulnerability and the hero's dodge chance (p_evasion). */
export interface HeroHit {
  dodged: boolean;
  shield: number;
  hp: number;
}

export function tryHurtHero(run: Run, damage: number): HeroHit {
  if (isInvulnerable(run.player)) return { dodged: false, shield: 0, hp: 0 };
  if (run.player.dodge > 0 && run.rng() < run.player.dodge) return { dodged: true, shield: 0, hp: 0 };
  const invuln = run.combat?.invulnSeconds ?? 0;
  return { dodged: false, ...hurtHero(run.player, damage, invuln) };
}

/** Queues an incoming hit for this step; only the highest raw hit resolves at Consume (KTD3). */
export function queueHeroHit(run: Run, damage: number, kind: string, source = 0, sourceId?: string): void {
  if (!Number.isFinite(damage) || damage <= 0) return;
  if (!run.pendingHeroHit || damage > run.pendingHeroHit.raw) {
    run.pendingHeroHit = { raw: damage, source, kind, sourceId };
  }
}

/** Resolves the highest queued hit of the step once, emitting events, telemetry, and retaliate hook. */
export function resolveHeroStepHit(run: Run): HeroHit {
  const pending = run.pendingHeroHit;
  run.pendingHeroHit = null;
  if (!pending || pending.raw <= 0) return { dodged: false, shield: 0, hp: 0 };
  const shieldBefore = run.player.shield;
  // Vulnerable raises the incoming hit before shield/armor (R10).
  const hit = tryHurtHero(run, pending.raw * heroDamageTakenMultiplier(run));
  if (hit.dodged) {
    run.events.push(EVT_DODGE, run.player.x, run.player.y, 0);
    return hit;
  }
  if (hit.shield > 0) {
    run.events.push(EVT_BLOCK, run.player.x, run.player.y, Math.round(hit.shield));
    if (shieldBefore > 0 && run.player.shield <= 0) {
      run.events.push(EVT_SHIELD_BREAK, run.player.x, run.player.y, 0);
    }
    run.onHeroShieldDamage?.(run, shieldBefore, run.player.shield, pending);
  }
  if (hit.hp > 0) {
    run.tookDamageThisStep = true;
    run.telemetry.damageTaken += hit.hp;
    run.telemetry.damageByKind[pending.kind] = (run.telemetry.damageByKind[pending.kind] ?? 0) + hit.hp;
    run.telemetry.lastHitSource = { phase: run.phase, kind: pending.kind, sourceId: pending.sourceId };
    run.events.push(EVT_HERO_HURT, run.player.x, run.player.y, Math.round(hit.hp));
    run.onHeroHpDamage?.(run, hit.hp, pending);
  }
  return hit;
}

/** Queues enemy→hero contact hits during Consume phase. */
export function collectContactHits(run: Run): void {
  if (isInvulnerable(run.player)) return;
  const pr = run.combat?.heroRadius ?? 0;
  for (const e of run.enemies.enemies) {
    if (e.hp <= 0) continue;
    if (isAttachment(e) || e.dashing) continue; // attachment bodies and dashes never add contact
    const dx = e.x - run.player.x;
    const dy = e.y - run.player.y;
    const r = e.radius + pr;
    if (dx * dx + dy * dy <= r * r) {
      queueHeroHit(run, e.damage, e.boss ? 'boss_contact' : 'enemy_contact', 0, e.kind);
    }
  }
}

/**
 * Queues enemy→summon contact hits during Consume phase (plan U12). Runs beside the hero
 * collection but independently of hero invulnerability; with no summons it returns at once.
 * The highest hit per summon settles once in stepSummonsConsume.
 */
export function collectSummonContactHits(run: Run): void {
  if (run.summons.length === 0) return;
  for (const e of run.enemies.enemies) {
    if (e.hp <= 0) continue;
    for (const summon of run.summons) {
      if (summon.fromCut === true || summon.hp <= 0) continue;
      const dx = e.x - summon.x;
      const dy = e.y - summon.y;
      const r = e.radius + summon.radius;
      if (dx * dx + dy * dy <= r * r) queueSummonHit(run, summon, e.damage);
    }
  }
}

/** Standalone contact damage helper (queues and resolves immediately for direct callers/tests). */
export function enemyContactDamage(run: Run): void {
  collectContactHits(run);
  resolveHeroStepHit(run);
}

// --- Loot from kills ---

/** Spawns ground pickups for all kills recorded this step (U2).
 *  Call AFTER cleanupDead (which fills killsThisStep) and BEFORE clearing it. */
export function grantKillRewards(run: Run): number {
  spawnKillPickups(run);
  return 0;
}
