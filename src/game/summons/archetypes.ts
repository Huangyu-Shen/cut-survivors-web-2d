// Summon archetypes (plan KTD7). Every summon card row is classified by the fields it
// carries, never by its card id, so a new summon card only needs data. Serves R7, R14.
import type { Row } from '../../content';

/** The six reusable behaviours every summon row maps onto. */
export type SummonArchetype = 'shooter' | 'pulse' | 'melee' | 'charger' | 'hopper' | 'bomber';

/**
 * The one archetype a row belongs to, in the plan's field order:
 * explosionRadius → bomber, chargeSpeed → charger, hopInterval → hopper,
 * attackInterval → melee, pulse → pulse, fireRate → shooter.
 */
export function classify(row: Row): SummonArchetype {
  if (row.explosionRadius !== undefined) return 'bomber';
  if (row.chargeSpeed !== undefined) return 'charger';
  if (row.hopInterval !== undefined) return 'hopper';
  if (row.attackInterval !== undefined) return 'melee';
  if (row.pulse !== undefined) return 'pulse';
  if (row.fireRate !== undefined) return 'shooter';
  throw new Error('summon row has no archetype field: need explosionRadius, chargeSpeed, hopInterval, attackInterval, pulse or fireRate');
}
