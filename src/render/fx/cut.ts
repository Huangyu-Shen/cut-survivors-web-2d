// One piece of paper as PixiJS graphics: hand-cut outline and its shadow.
import { Container, Graphics } from 'pixi.js';
import { rough, type Point } from '../../core';

/**
 * A piece lifted off the table by lift, drawn around its own origin. Turn it
 * with turn, so the shadow keeps falling to the same side.
 */
export function cut(points: readonly Point[], color: string, lift = 6, jag = 1.2): Container {
  const edge = rough(points, jag).flat(), node = new Container();
  const shadow = new Graphics().poly(edge).fill({ color: '#372612', alpha: 0.24 });
  shadow.position.set(lift * 0.75, lift);
  shadow.visible = lift > 0;
  node.addChild(shadow, new Graphics().poly(edge).fill(color));
  return node;
}

/** Turns a piece made by cut, leaving its shadow on the same side. */
export function turn(piece: Container, angle: number): void {
  for (const child of piece.children) child.rotation = angle;
}

/** Overshoots and settles; k from 0 to 1. */
export const easeBack = (k: number): number => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
/** Fast then slow; k from 0 to 1. */
export const easeOut = (k: number): number => 1 - (1 - k) ** 3;
