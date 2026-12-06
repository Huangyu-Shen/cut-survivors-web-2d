import type { Behaviour } from './behaviour';

/**
 * Economy card: grants gold or essence under conditions (kill-based, idle-based,
 * move-based, time-based). Gold roll/pickup/consume all live in integration
 * layer — row values (goldAmount, killInterval, moveThreshold, ...) are read
 * there. This behaviour is a placeholder so effect.test.ts can iterate.
 */
export const economy = (): Behaviour => (_state, _row, _world, _dt) => {
  // Economy trigger logic lives in integration layer.
  // No-op here — exists only so effect.test.ts can iterate templates.
};
