import type { Behaviour } from './behaviour';

/**
 * Trigger effect: fires when a game condition (hit, shield break, kill, ...)
 * is met. The **condition check AND the cooldown gate both live in integration
 * layer** — this behaviour is a pure no-op so effect.test.ts can iterate
 * templates. Integration reads row.cooldown / row.damage / row.radius / ...
 * at the right moment and decides whether to fire.
 */
export const trigger = (): Behaviour => (_state, _row, _world, _dt) => {
  // No-op. See file-level comment.
};
