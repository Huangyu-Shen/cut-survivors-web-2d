// Hero damage resolution, single-highest-hit queuing, and kill reward hooks.
import type { Player } from '../player';
import type { LootTuning } from '../../content';
import { addXp, layerTime, type Run } from '../world/run';
import { EVT_BLOCK, EVT_DODGE, EVT_HERO_HURT, EVT_LEVEL_UP, EVT_SHIELD_BREAK } from './events';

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
  const hit = tryHurtHero(run, pending.raw);
  if (hit.dodged) {
    run.events.push(EVT_DODGE, run.player.x, run.player.y, 0);
    return hit;
  }
  if (hit.shield > 0) {
    run.events.push(EVT_BLOCK, run.player.x, run.player.y, Math.round(hit.shield));
    if (shieldBefore > 0 && run.player.shield <= 0) {
      run.events.push(EVT_SHIELD_BREAK, run.player.x, run.player.y, 0);
    }
  }
  if (hit.hp > 0) {
    run.tookDamageThisStep = true;
    run.telemetry.damageTaken += hit.hp;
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
    const dx = e.x - run.player.x;
    const dy = e.y - run.player.y;
    const r = e.radius + pr;
    if (dx * dx + dy * dy <= r * r) {
      queueHeroHit(run, e.damage, e.boss ? 'boss_contact' : 'enemy_contact', 0, e.kind);
    }
  }
}

/** Standalone contact damage helper (queues and resolves immediately for direct callers/tests). */
export function enemyContactDamage(run: Run): void {
  collectContactHits(run);
  resolveHeroStepHit(run);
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
 *  Call AFTER cleanupDead (which fills killsThisStep) and BEFORE clearing it. */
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
  const ups = addXp(run, Math.round(xp * (1 + bonus.xpBonus) * 100) / 100);
  if (ups > 0) {
    run.telemetry.levelUps += ups;
    run.events.push(EVT_LEVEL_UP, run.player.x, run.player.y, run.level);
  }
  return ups;
}
