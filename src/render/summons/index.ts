// Baking the summon paper (Area D plan KTD10). Every composed part of a figure is
// cut once, painted into a texture through the injected `bake`, and kept under the
// key `${kind}:${camp}`; after that a summon is only sprites, never new geometry.
import type { Container, Texture } from 'pixi.js';
import type { Point } from '../../core';
import { cut } from '../fx/cut';
import { composeFigure, figureFor, type Camp, type ComposedPart, type Gait } from './figures';

export { FIGURES, composeFigure, figureFor, type Camp, type ComposedPart, type FigureSpec, type Gait } from './figures';
export { LAYERS, FOLLOWS, type Follow, type PartLayer, type PartSpec } from './parts';

/** A part with its paper painted into a texture. */
export interface BakedPart extends Omit<ComposedPart, 'polys'> {
  texture: Texture;
  /** Where the part's origin sits inside the texture, 0–1 on each axis (a sprite anchor). */
  anchor: Point;
}

/** One side's version of a summon, ready to put on sprites. */
export interface BakedFigure {
  kind: string;
  camp: Camp;
  gait: Gait;
  parts: readonly BakedPart[];
}

/** Paints a node into a texture once (FxStage.bake). */
export type Bake = (node: Container) => Texture;

/** The registry of baked figures. */
export interface SummonBaker {
  /** The baked figure for a kind and side; the first call bakes it, later calls reuse it. */
  figure(kind: string, camp: Camp): BakedFigure;
  /** How many figures have been baked so far. */
  size(): number;
}

/** The cut paper of one composed part: every polygon cut and lifted on its own, around the part's origin. */
function paperOf(part: ComposedPart): Container {
  const [first, ...rest] = part.polys.map(poly => cut(poly, part.color, part.lift, part.jag));
  for (const piece of rest) first!.addChild(...piece.children);
  return first!;
}

/**
 * A baker that paints through `bake` and remembers each figure by `${kind}:${camp}`.
 * `compose` is injectable so a test can count calls without a renderer.
 */
export function makeSummonBaker(bake: Bake, compose: typeof composeFigure = composeFigure): SummonBaker {
  const done = new Map<string, BakedFigure>();
  return {
    figure(kind, camp) {
      const key = `${kind}:${camp}`, known = done.get(key);
      if (known) return known;
      const parts = compose(kind, camp).map((part): BakedPart => {
        const { polys: _polys, ...rest } = part, node = paperOf(part), box = node.getLocalBounds();
        const anchor: Point = [box.width > 0 ? -box.x / box.width : 0.5, box.height > 0 ? -box.y / box.height : 0.5];
        return { ...rest, texture: bake(node), anchor };
      });
      const baked: BakedFigure = { kind, camp, gait: figureFor(kind).gait, parts };
      done.set(key, baked);
      return baked;
    },
    size: () => done.size,
  };
}
