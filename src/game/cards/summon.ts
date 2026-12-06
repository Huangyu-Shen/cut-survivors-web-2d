import type { Behaviour } from './behaviour';

/**
 * Summon unit: behaviour is a per-frame placeholder.
 * The integration layer reads row.duration, row.count, row.fireRate, ...
 * to spawn actual entities with their own AI and lifetime — this module
 * does not create the units themselves. Row values live in JSON and
 * are validated by content/cards.ts NEEDS table.
 */
export const summon = (): Behaviour => (_state, _row, _world, _dt) => {
  // Summon behaviour (entity creation, unit AI) lives in integration layer.
  // No-op here — exists only so effect.test.ts can iterate templates.
};
