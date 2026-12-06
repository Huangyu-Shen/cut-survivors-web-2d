// Routes pendingShots from card behaviours into enemy damage.
//
// U14 simplification: shots are instant-hit — no bullet flight, no grid.
// projectiles aim at nearest enemy within range (see nearestEnemy).
// melee/area apply damage to all enemies within radius from the hero / area centre.
//
// Real bullet flight + hit-cooldown + grid join in later units when we need
// bullet visuals and multi-hit pierce semantics.
import type { Shot } from '../cards';
import type { EnemyRuntime } from '../enemies/runtime';

/** Apply damage to enemies from this step's card shots. Adds KillEvent entries
 *  to runtime.killsThisStep for every enemy that drops to or below 0.
 *
 *  Shot semantics: projectile has speed>0 (instant-hit approximated), melee/area
 *  have speed=0 and carry their zone radius in shot.range. */
export function applyShots(runtime: EnemyRuntime, shots: readonly Shot[]): void {
  for (const shot of shots) {
    if (shot.speed === 0 && shot.range > 0) {
      // Area / melee zone — damage all enemies within range of (shot.x, shot.y).
      const r2 = shot.range * shot.range;
      for (const e of runtime.enemies) {
        if (e.hp <= 0) continue;
        const dx = e.x - shot.x;
        const dy = e.y - shot.y;
        if (dx * dx + dy * dy <= r2) hurtEnemy(e, shot.damage);
      }
    } else {
      // Projectile — instant hit. Find nearest enemy within shot.range from hero.
      const reach = shot.range > 0 ? shot.range : 120;
      const reach2 = reach * reach;
      let best: typeof runtime.enemies[number] | null = null;
      let bestD = reach2;
      for (const e of runtime.enemies) {
        if (e.hp <= 0) continue;
        const dx = e.x - shot.x;
        const dy = e.y - shot.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD) { bestD = d2; best = e; }
      }
      if (best) hurtEnemy(best, shot.damage);
    }
  }
}

/** Reduces an enemy's HP by damage (minus armour after penetration, floored at 1 per hit).
 *  `penShare` ignores that share of the armour (p_focus); `penCap` is the injected ceiling.
 *  Returns the damage actually dealt so lifesteal can heal from it.
 *  Flash ticks so draw code can show a brief tint. Caller records kill when HP
 *  drops to 0 or below. */
export function hurtEnemy(
  e: { hp: number; armor: number; flash: number; reduction?: number },
  damage: number,
  penShare = 0,
  penCap = 1,
): number {
  const pen = Math.min(Math.max(0, penShare), penCap);
  // A warden's aura takes its share off what armour lets through.
  const dealt = Math.max(1, (damage - e.armor * (1 - pen)) * (1 - (e.reduction ?? 0)));
  e.hp -= dealt;
  e.flash = 0.15; // brief — draw reads this
  return dealt;
}
