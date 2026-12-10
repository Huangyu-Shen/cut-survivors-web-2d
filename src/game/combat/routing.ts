// Unified enemy damage entry point (KTD3): merges hitEnemy, DamageRecord, lifesteal, and combat events.
import { isAttachment, type EnemyInstance } from '../enemies/runtime';
import type { Run } from '../world/run';
import { hitEnemy, type EnemyHit } from './damage';
import { EVT_CRIT, EVT_HIT } from './events';
import { healFromDamage } from './hero';
import { recordHit } from './record';

/** Reduces an enemy's HP by damage (minus armour after penetration, floored at 1 per hit).
 *  Retained for isolated enemy-behaviour unit tests without a full Run damage pipeline. */
export function hurtEnemy(
  e: { hp: number; armor: number; flash: number; reduction?: number },
  damage: number,
  penShare = 0,
  penCap = 1,
  flashSeconds = 0,
): number {
  const pen = Math.min(Math.max(0, penShare), penCap);
  const dealt = Math.max(1, (damage - e.armor * (1 - pen)) * (1 - (e.reduction ?? 0)));
  e.hp -= dealt;
  e.flash = flashSeconds;
  return dealt;
}

/** Single canonical enemy damage path during a Run: computes armour pen + warden aura,
 *  records effective/overkill damage per source card, heals lifesteal, and emits EVT_HIT/EVT_CRIT. */
export function damageEnemy(
  run: Run,
  e: EnemyInstance,
  rawDamage: number,
  sourceSlot: number,
  extraPen = 0,
  crit = false,
): EnemyHit {
  const penCap = run.combat?.armorPenCap ?? run.bulletTuning?.armorPenCap ?? 1;
  const invulnSeconds = run.combat?.invulnSeconds ?? 0;
  const baseHit = hitEnemy(rawDamage, e.armor, [run.bonuses.armorPen, extraPen], e.hp, { armorPenCap: penCap, invulnSeconds });
  const reduction = e.reduction ?? 0;
  const dealt = reduction > 0 ? Math.max(1, Math.round(baseHit.dealt * (1 - reduction))) : baseHit.dealt;
  const effective = Math.min(dealt, Math.max(0, e.hp));
  const hit: EnemyHit = {
    dealt,
    effective,
    overkill: Math.max(0, dealt - effective),
    killed: dealt >= e.hp,
  };
  // Only the blow that takes a living enemy down is a kill; a later hit on the
  // not-yet-cleaned corpse is not, and attachments are part of their owner.
  const finished = e.hp > 0 && e.hp - hit.dealt <= 0 && !isAttachment(e);
  e.hp -= hit.dealt;
  e.flash = run.combat?.enemyFlashSeconds ?? 0;
  // Any non-negative integer slot is recorded; recordHit grows the arrays past the
  // old 32-slot cap instead of dropping late sources (plan U7/KTD7).
  if (Number.isInteger(sourceSlot) && sourceSlot >= 0) {
    recordHit(run.damageRecord, sourceSlot, hit, finished);
  }
  healFromDamage(run, hit.dealt);
  run.events.push(crit ? EVT_CRIT : EVT_HIT, e.x, e.y, Math.round(hit.dealt));
  return hit;
}
