import type { Tuning } from '../../content';

/** The game's own state; window.game.state reports it to the checks. */
export interface State {
  /** Seconds of play. */
  t: number;
  score: number;
  x: number;
  y: number;
}

/** The size of the play field, in logical pixels. */
export const FIELD = { w: 320, h: 180, size: 8 } as const;

/** A new session's state. */
export function newState(): State {
  return { t: 0, score: 0, x: (FIELD.w - FIELD.size) / 2, y: (FIELD.h - FIELD.size) / 2 };
}

/** Which way the player is pushing, each -1, 0 or 1. */
export interface Move {
  dx: number;
  dy: number;
}

/** One step of play: moves the square, kept inside the field. */
export function update(state: State, move: Move, tuning: Tuning, dt: number): void {
  state.t += dt;
  state.x = clamp(state.x + move.dx * tuning.speed * dt, 0, FIELD.w - FIELD.size);
  state.y = clamp(state.y + move.dy * tuning.speed * dt, 0, FIELD.h - FIELD.size);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}
