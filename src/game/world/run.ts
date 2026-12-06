import type { Character, Layer } from '../../content';
import { makeRng, type Events } from '../../core';
import { createPlayer, movePlayer, type Move, type Player } from '../player';
import { createClock, tickClock, type RunClock } from './clock';

/** The high-level scene inside a run; app owns title and modal navigation. */
export type RunPhase = 'field' | 'boss' | 'transition' | 'settlement';

/** Movement input shared by keyboard and pointer devices. */
export type InputState = Move;

/** Card bookkeeping shared by U5–U9. Owned cards occupy slots; sealed ones do not. */
export interface CardLoadout {
  owned: string[];
  sealed: string[];
}

/** The single authoritative state of one run. Later units add systems here. */
export interface Run {
  readonly character: Character;
  readonly layers: readonly Layer[];
  readonly rng: () => number;
  readonly events: Events | null;
  clock: RunClock;
  phase: RunPhase;
  layerIndex: number;
  player: Player;
  cards: CardLoadout;
  /** The main weapon stays fixed even after that card is sealed. */
  startingWeapon: string;
  /** Seconds of active play, read from the single clock. */
  readonly t: number;
  xp: number;
  level: number;
  gold: number;
  cuts: number;
  kills: number;
}

/** Values needed to start a deterministic run from validated content. */
export interface RunOptions {
  character: Character;
  layers: readonly Layer[];
  seed: number;
  /** Event storage arrives with combat in U2; absent keeps U1 lightweight. */
  events?: Events;
}

/** Creates level one at the world origin, with no cards yet beyond the fixed weapon. */
export function createRun(options: RunOptions): Run {
  return {
    character: options.character,
    layers: options.layers,
    rng: makeRng(options.seed),
    events: options.events ?? null,
    clock: createClock(),
    phase: 'field',
    layerIndex: 0,
    player: createPlayer(options.character),
    cards: { owned: [], sealed: [] },
    startingWeapon: options.character.startingWeapon,
    get t() { return this.clock.elapsed; },
    xp: 0,
    level: 1,
    gold: 0,
    cuts: 0,
    kills: 0,
  };
}

/**
 * Advances one fixed simulation step. The ordered systems from the plan are
 * added by later units; U1 contains clock and movement only.
 */
export function stepRun(run: Run, move: Move, dt: number): void {
  if (!Number.isFinite(dt) || dt <= 0) return;
  if (run.phase === 'settlement' || run.clock.paused) {
    run.player.vx = 0;
    run.player.vy = 0;
    return;
  }
  tickClock(run.clock, dt);
  // Player invulnerability is decremented here until the damage system owns it.
  run.player.safeFor = Math.max(0, run.player.safeFor - dt);
  movePlayer(run.player, move, dt);
}

/** The current floor; all runs are created with three validated layers. */
export function currentLayer(run: Run): Layer {
  return run.layers[run.layerIndex]!;
}
