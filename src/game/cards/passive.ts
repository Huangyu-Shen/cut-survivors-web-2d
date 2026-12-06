import type { Behaviour } from './behaviour';

/**
 * Passive card: no per-frame behaviour. Row values (armorPenBonus, countBonus, ...)
 * are read directly by the integration layer (damage.ts, player/stats.ts, ...).
 * This behaviour is a no-op — exists only so effect.test.ts can iterate templates.
 */
export const passive = (): Behaviour => (_state, _row, _world, _dt) => {
  // No-op.
};
