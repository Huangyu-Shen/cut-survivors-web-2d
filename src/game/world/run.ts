import type { Character, Layer, Card } from '../../content';
import { makeRng, type Events } from '../../core';
import { createPlayer, movePlayer, type Move, type Player } from '../player';
import { buildCardStates, stepRunCards, type CardWorld, type Shot } from '../cards';
import { createClock, tickClock, type RunClock } from './clock';
import type { CardState } from '../cards/behaviour';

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
  /** Runtime states for every owned-unsealed card. Built by runtime.buildCardStates. */
  cardStates: CardState[];
  /** Shots fired this step by card behaviours — combat consumes after stepRun. */
  pendingShots: Shot[];
  /** The main weapon stays fixed even after that card is sealed. */
  startingWeapon: string;
  /** Seconds of active play, read from the single clock. */
  readonly t: number;
  xp: number;
  level: number;
  gold: number;
  cuts: number;
  kills: number;
  /** XP curve: [level, xpNeededForThatLevel], injected from content layer. */
  readonly xpCurve: readonly (readonly [number, number])[];
}

/** Values needed to start a deterministic run from validated content. */
export interface RunOptions {
  character: Character;
  layers: readonly Layer[];
  seed: number;
  /** XP lookup: return xp needed to reach level L. */
  xpCurve: readonly (readonly [number, number])[];
  /** Event storage arrives with combat in U2; absent keeps U1 lightweight. */
  events?: Events;
  /** Pre-built card table — typically allCards() from content. Injected so
   * this module never imports content values directly (architecture boundary). */
  cards?: readonly Card[];
}

/** Creates level one at the world origin. If options.cards is supplied, the
 * starting weapon is auto-added to owned and cardStates are built. */
export function createRun(options: RunOptions): Run {
  const run: Run = {
    character: options.character,
    layers: options.layers,
    rng: makeRng(options.seed),
    events: options.events ?? null,
    clock: createClock(),
    phase: 'field',
    layerIndex: 0,
    player: createPlayer(options.character),
    cards: { owned: [], sealed: [] },
    cardStates: [],
    pendingShots: [],
    startingWeapon: options.character.startingWeapon,
    get t() { return this.clock.elapsed; },
    xp: 0,
    level: 1,
    gold: 0,
    cuts: 0,
    kills: 0,
    xpCurve: options.xpCurve,
  };
  // Auto-inject starting weapon and build card states if caller passed cards.
  if (options.cards) {
    if (!run.cards.owned.includes(run.startingWeapon)) run.cards.owned.unshift(run.startingWeapon);
    run.cardStates = buildCardStates(run.cards.owned, options.cards);
  }
  return run;
}

/** How much XP is needed to reach the target level. */
export function xpFor(run: Run, level: number): number {
  if (level <= 1) return 0;
  const row = run.xpCurve.find(([lv]) => lv === level);
  if (row) return row[1];
  // Extrapolate beyond the curve (rare).
  const last = run.xpCurve[run.xpCurve.length - 1]!;
  const extra = level - last[0];
  return Math.round(last[1] * Math.pow(1.3, extra));
}

/**
 * Adds XP to the run. Returns the number of level-ups that occurred
 * (typically 0 or 1 per call; callers should consume in a loop if
 * a burst of XP crosses multiple thresholds).
 */
export function addXp(run: Run, amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  run.xp += amount;
  let ups = 0;
  while (run.level < 100 && run.xp >= xpFor(run, run.level + 1)) {
    run.level += 1;
    ups += 1;
  }
  return ups;
}

/**
 * Advances one fixed simulation step.
 *
 * Systems in order: clock → player move → card behaviours (this unit).
 * Combat (hits on enemies, gold drops) arrives when enemy system is wired in —
 * pendingShots are collected here but not routed into damage yet.
 *
 * nearest() is stubbed until enemy system joins Run. When it does,
 * behaviours with projectile/melee/area templates will auto-fire against
 * enemies in range; summon/orbit/trigger/economy/passive remain no-op.
 */
export function stepRun(run: Run, move: Move, dt: number): void {
  if (!Number.isFinite(dt) || dt <= 0) return;
  if (run.phase === 'settlement' || run.clock.paused) {
    run.player.vx = 0;
    run.player.vy = 0;
    return;
  }
  tickClock(run.clock, dt);
  run.player.safeFor = Math.max(0, run.player.safeFor - dt);
  movePlayer(run.player, move, dt);

  const world: CardWorld = {
    hero: {
      x: run.player.x,
      y: run.player.y,
      faceX: Math.cos(run.player.facing),
      faceY: Math.sin(run.player.facing),
    },
    nearest: () => null, // TODO: enemy system fills this in (returns nearest enemy within range)
    shoot: () => {},     // stepRunCards overrides with captured → pendingShots.push
    hasTakenDamage: () => false, // TODO: hit record system
    markHit: () => {},           // TODO: hit record system
  };

  stepRunCards(run, run.cardStates, world, dt, run.pendingShots);
}

/** The current floor; all runs are created with three validated layers. */
export function currentLayer(run: Run): Layer {
  return run.layers[run.layerIndex]!;
}
