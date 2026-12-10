// Frame-to-frame visual interpolation between fixed simulation steps (Area F
// U2). The simulation steps at a steady 60Hz while the screen redraws at its own
// rate; remembering where each entity stood before the last step lets the draw
// sit between the two states instead of ticking. Purely visual: the spots live
// in a WeakMap keyed by the entity, and Run state is never touched.

/** Where to draw things this frame, between the last two simulation steps. */
export interface Interpolator {
  /** Records where an entity stood before the next simulation step moves it. */
  remember(entity: object, x: number, y: number): void;
  /**
   * Where to draw an entity this frame. The pair is shared scratch: read both
   * values before calling again. An entity nobody remembered, or one that
   * jumped further than the snap distance (a teleport), is drawn where it is.
   */
  pos(entity: object, x: number, y: number, alpha: number): readonly [number, number];
}

/**
 * An interpolator that snaps instead of gliding across any jump larger than
 * `snapDistance` world units in one step.
 */
export function makeInterpolator(snapDistance: number): Interpolator {
  const before = new WeakMap<object, [number, number]>();
  const scratch: [number, number] = [0, 0];
  return {
    remember(entity, x, y) {
      const spot = before.get(entity);
      if (spot) { spot[0] = x; spot[1] = y; } else before.set(entity, [x, y]);
    },
    pos(entity, x, y, alpha) {
      const spot = before.get(entity);
      if (!spot || alpha >= 1) { scratch[0] = x; scratch[1] = y; return scratch; }
      scratch[0] = Math.abs(x - spot[0]) > snapDistance ? x : spot[0] + (x - spot[0]) * alpha;
      scratch[1] = Math.abs(y - spot[1]) > snapDistance ? y : spot[1] + (y - spot[1]) * alpha;
      return scratch;
    },
  };
}
