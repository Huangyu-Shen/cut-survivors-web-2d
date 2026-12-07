import type { Behaviour } from './behaviour';

/**
 * Trigger effect: fires when a game condition (hit, shield break, kill, ...) is
 * met. The condition check and the firing live in the reaction dispatcher in the
 * combat layer; this behaviour only runs the card's cooldown clock so `wait` is
 * ready when the hit lands (plan U5). It never fires on its own.
 */
export const trigger = (): Behaviour => (state, _row, _world, dt) => {
  // The condition check and the firing live in the reaction dispatcher (plan U5);
  // the behaviour only runs the card's cooldown clock so `wait` is ready when the hit lands.
  state.wait = Math.max(0, state.wait - dt);
};
