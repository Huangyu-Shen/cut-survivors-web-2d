// What a card may do to the world. The real run implements CardWorld; the effect
// check implements it too and writes down what happened (plan KTD8). A new kind
// of effect is a new method here, so the check can see it.
import type { Card, Row, Template } from '../../content';

export interface Point { x: number; y: number; kind?: 'elite' | 'ranged' | 'boss' | 'normal' }

export interface Shot {
  x: number; y: number;
  /** Direction, unit length. */
  dx: number; dy: number;
  speed: number;
  range: number;
  damage: number;
  pierce: number;
  homing: boolean;
  /** The card's slot in the run, for the damage record. */
  source: number;
  /** Whether this shot rolled a critical hit. */
  crit?: boolean;
  /** Area shots only: enemies inside slide this far away from the centre (negative pulls them in). */
  push?: number;
  /** Area shots only: enemies inside slow down by this share for `slowFor` seconds. */
  slow?: number;
  slowFor?: number;
  /** Area shots only: shield the hero gains, never taking the shield above `shieldCap`. */
  shield?: number;
  shieldCap?: number;
}

/** Target preference for nearest(): lower score = better match. */
export type TargetPreference = (enemy: Point, distance: number) => number;

export interface CardWorld {
  readonly hero: Readonly<Point & { faceX: number; faceY: number }>;
  /**
   * The best enemy within range of a point, or null. Uses the grid.
   * When pref is supplied, prefer enemies with lower score (closer or matching priority);
   * default is "pure distance".
   */
  nearest(from: Point, range: number, pref?: TargetPreference): Point | null;
  /** Default spread in radians per extra projectile when card row omits `spread`. */
  readonly defaultSpread?: number;
  shoot(shot: Shot): void;
  /** Has the hero been hit since the last card check? Lateral stance trait reads this. */
  hasTakenDamage(): boolean;
  /** Called when the hero takes a hit during this run; posture traits watch for it. */
  markHit(): void;
  /** Deploys one summon unit near (x, y); returns false when the field or kind cap is full. */
  summon?(req: { cardId: string; source: number; x: number; y: number; facing: number }): boolean;
}

/** One owned card while it is held or sealed. */
export interface CardState {
  card: Card;
  /** 0 is the first level. */
  level: number;
  source: number;
  /** Seconds until it acts again. */
  wait: number;
  /** Orbit cards: how far the blades have turned, and seconds since the card began. */
  angle?: number;
  clock?: number;
  /** Summon cards: seconds remaining before redeployment, and total redeploy window (R18). */
  redeployLeft?: number;
  redeployTotal?: number;
  /** Economy cards: accumulated fractional gold or kill counter. */
  goldCarry?: number;
  killCarry?: number;
}

/** Advances one card by one fixed step. */
export type Behaviour = (state: CardState, row: Row, world: CardWorld, dt: number) => void;

export type Behaviours = Partial<Record<Template, Behaviour>>;
