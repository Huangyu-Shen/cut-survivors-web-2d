// A line of ink text on the paper, for the preview sheets in src/devtools (which may not import PixiJS).
import { Text } from 'pixi.js';
import { INK } from '../../core';

/**
 * A bold ink label with its top-left corner at (x, y).
 *
 * @example
 * stage.layers.actors.addChild(makeLabel('我方静态', 222, 24));
 */
export function makeLabel(value: string, x: number, y: number, size = 14): Text {
  const label = new Text({ text: value, style: { fontSize: size, fontFamily: 'Microsoft YaHei, PingFang SC, sans-serif', fill: INK, fontWeight: '700' } });
  label.position.set(x, y);
  return label;
}
