import { resolveMilestoneAtLevel, computeFinalCooldown } from './attributes.mjs';
import { applyDamageToTarget, findTargetsInRange } from './weapons.mjs';
import { addGoldWithDebt } from './economy.mjs';

/**
 * Spawn/refresh active player summons and advance their autonomous attacks and lifecycles.
 */
export function stepSummons(run, dt, stats, constants) {
  const t = run.clock.t;
  const durMult = 1 + (stats.durationPct || 0);
  const mightMult = 1 + (stats.mightPct || 0);

  for (const entry of run.ownedCards.values()) {
    const spec = entry.card.playerSpec;
    if (spec?.template !== 'summon' && !spec?.dualEconomySummon) continue;

    const ms = resolveMilestoneAtLevel(spec.milestones, entry.level) || {};
    const desiredCount = Math.max(1, Math.round(ms.count || 1));
    const currentOwned = run.summons.filter((s) => s.cardId === entry.cardId);

    if (currentOwned.length < desiredCount) {
      const readyAt = run.activeWeaponsCooldowns.get(entry.cardId) ?? 0;
      if (t >= readyAt) {
        const idx = currentOwned.length;
        const angle = (Math.PI * 2 * idx) / desiredCount;
        run.summons.push({
          id: `sum_${entry.cardId}_${Math.floor(t * 1000)}_${idx}`,
          cardId: entry.cardId,
          pattern: spec.pattern,
          nameZh: entry.card.nameZh,
          x: run.player.x + Math.cos(angle) * 64,
          y: run.player.y + Math.sin(angle) * 64,
          orbitAngle: angle,
          hp: ms.hp || 50,
          maxHp: ms.hp || 50,
          damage: Math.max(1, Math.round((ms.damage || ms.trap_damage || 15) * mightMult)),
          attackCd: ms.attack_cd || 0.85,
          nextAttackAt: t + 0.3,
          healTick: ms.heal_tick || 0,
          bankRate: ms.save_per_tick || 0,
          bankInterval: ms.interval || 5.0,
          nextBankAt: t + (ms.interval || 5.0),
          bankedGold: 0,
          expireAt: t + (ms.duration || 14) * durMult,
        });
        const respawnCd = computeFinalCooldown(spec.baseCooldown || 3.5, stats.cooldownPct, constants.minCardCooldown);
        run.activeWeaponsCooldowns.set(entry.cardId, t + respawnCd);
      }
    }
  }

  const survivors = [];
  for (const s of run.summons) {
    if (t >= s.expireAt || s.hp <= 0) {
      if (s.bankedGold > 0) {
        addGoldWithDebt(run, s.bankedGold, { stats });
      }
      continue;
    }

    if (s.pattern === 'follow_shooter' || s.pattern === 'orbit_familiars' || s.pattern === 'heroic_spirit') {
      s.orbitAngle += dt * 1.8;
      s.x = run.player.x + Math.cos(s.orbitAngle) * 58;
      s.y = run.player.y + Math.sin(s.orbitAngle) * 58;
    }

    if (s.bankRate > 0 && t >= s.nextBankAt) {
      s.nextBankAt = t + s.bankInterval;
      s.bankedGold += s.bankRate;
    }

    if (t >= s.nextAttackAt) {
      s.nextAttackAt = t + s.attackCd;
      const targets = findTargetsInRange(run, s.x, s.y, 380);
      if (targets.length > 0) {
        applyDamageToTarget(run, targets[0].target, s.damage, false, stats);
      }
      if (s.healTick > 0 && run.player.hp < stats.effectiveMaxHp) {
        run.player.hp = Math.min(stats.effectiveMaxHp, run.player.hp + s.healTick);
      }
    }

    survivors.push(s);
  }
  run.summons = survivors;
}
