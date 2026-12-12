// What a hit does besides its damage: stack a mark, drop gold, slow, shove, shield the hero.
// Area, melee and flying shots all settle these here, so a card (or a later affix) that
// carries an effect works the same on any of them (plan U1/KTD2).
import { isAttachment, type EnemyInstance } from '../enemies/runtime';
import { spawnPickup } from '../loot/pickups';
import type { HitEffects } from '../cards';
import type { Run } from '../world/run';
import { casterDashBusy } from '../boss/dash';
import { EVT_MARK_BURST } from './events';
import { damageEnemy } from './routing';

/**
 * Settles the effects of one shot on the enemies it just hit, in one fixed order:
 * marks, gold, then per enemy slow and push, then the hero's shield once.
 * `ox`/`oy` is the shot's centre, the point enemies are pushed away from.
 */
export function applyHitEffects(
  run: Run, hits: readonly EnemyInstance[], fx: HitEffects, ox: number, oy: number, source: number,
): void {
  if (fx.mark) {
    // Mark stacks live per enemy and per source slot; a full stack bursts once and resets.
    for (const e of hits) {
      if (e.hp <= 0) continue;
      const marks = e.marks ?? (e.marks = {});
      const count = (marks[source] ?? 0) + 1;
      if (count >= fx.mark.max) {
        marks[source] = 0;
        damageEnemy(run, e, fx.mark.damage, source);
        run.events.push(EVT_MARK_BURST, e.x, e.y, fx.mark.damage);
      } else {
        marks[source] = count;
      }
    }
  }
  if (fx.goldPerHit) {
    // Attachments are BOSS property, never a gold pinata (RK2).
    for (const e of hits) {
      if (isAttachment(e)) continue;
      const gold = Math.min(fx.goldPerHit, fx.purse?.left ?? fx.goldPerHit);
      if (gold <= 0) break;
      if (fx.purse) fx.purse.left -= gold;
      spawnPickup(run, 'gold', e.x, e.y, gold);
    }
  }
  const defaultSlow = run.combat?.defaultSlowSeconds ?? 0;
  for (const e of hits) {
    if (fx.slow) { e.slowBy = fx.slow; e.slowLeft = fx.slowFor ?? defaultSlow; }
    // A cut-dash warning or an active charge owns the elite's body: push/pull must not
    // slide it off the corridor that was drawn from the frozen origin (KTD11).
    if (fx.push && !e.boss && !isAttachment(e)
      && !(e.casterId !== undefined && casterDashBusy(run, e.casterId))) {
      const dx = e.x - ox, dy = e.y - oy, d = Math.hypot(dx, dy) || 1;
      // A pull never carries an enemy past the centre, so it can be walked away from.
      const move = fx.push > 0 ? fx.push : -Math.min(-fx.push, d);
      e.x += (dx / d) * move; e.y += (dy / d) * move;
    }
  }
  if (fx.shield) run.player.shield = Math.max(run.player.shield, Math.min(run.player.shield + fx.shield, fx.shieldCap ?? Infinity));
}

/** True when the shot carries at least one effect. */
export function hasHitEffects(fx: HitEffects): boolean {
  return !!(fx.push || fx.slow || fx.shield || fx.mark || fx.goldPerHit);
}
