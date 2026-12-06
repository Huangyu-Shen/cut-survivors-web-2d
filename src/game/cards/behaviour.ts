// What a card may do to the world. The real run implements CardWorld; the effect
// check implements it too and writes down what happened (plan KTD8). A new kind
// of effect is a new method here, so the check can see it.
import type { Card, Row, Template } from '../../content';

export interface Point { x: number; y: number }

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
}

export interface CardWorld {
  readonly hero: Readonly<Point & { faceX: number; faceY: number }>;
  /** The nearest enemy within range of a point, or null. Uses the grid. */
  nearest(from: Point, range: number): Point | null;
  shoot(shot: Shot): void;
}

/** One owned card while it is held or sealed. */
export interface CardState {
  card: Card;
  /** 0 is the first level. */
  level: number;
  source: number;
  /** Seconds until it acts again. */
  wait: number;
}

/** Advances one card by one fixed step. */
export type Behaviour = (state: CardState, row: Row, world: CardWorld, dt: number) => void;

export type Behaviours = Partial<Record<Template, Behaviour>>;
