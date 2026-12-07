import type { Behaviour } from './behaviour';

/**
 * Trigger effect: fires when a game condition (hit, shield break, kill, ...)
 * is met. The **condition check AND the cooldown gate both live in integration
 * layer** — this behaviour is a pure no-op so effect.test.ts can iterate
 * templates. Integration reads row.cooldown / row.damage / row.radius / ...
 * at the right moment and decides whether to fire.
 */
export const trigger = (): Behaviour => (state, _row, _world, dt) => {
  // The condition check and the firing live in the reaction dispatcher (plan U5);
  // the behaviour only runs the card's cooldown clock so `wait` is ready when the hit lands.
  state.wait = Math.max(0, state.wait - dt);
};
