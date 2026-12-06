// Warnings on the table: a faint red area, the inside growing until it strikes,
// and a dashed edge marching around it.
import { Graphics } from 'pixi.js';
import { RED, hazardPolygons, type Hazard, type Point } from '../../core';

/** A warning and how far it is toward striking, from 0 to 1. */
export interface Warning { shape: Hazard; progress: number }
export interface Hazards { view: Graphics; draw(warnings: readonly Warning[], dt: number): void }

const DASH = 14, STRIDE = 23;

function dashes(g: Graphics, points: readonly Point[], shift: number): void {
  let walked = shift;
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length]!, length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!length) return;
    const on = (along: number): Point => [a[0] + ((b[0] - a[0]) * along) / length, a[1] + ((b[1] - a[1]) * along) / length];
    for (let k = Math.floor(walked / STRIDE); k * STRIDE < walked + length; k++) {
      const from = Math.max(0, k * STRIDE - walked), to = Math.min(length, k * STRIDE + DASH - walked);
      if (to > from) g.moveTo(...(on(from) as [number, number])).lineTo(...(on(to) as [number, number]));
    }
    walked += length;
  });
}

export function makeHazards(): Hazards {
  const view = new Graphics();
  let t = 0;
  return {
    view,
    draw(warnings, dt) {
      t += dt;
      view.clear();
      for (const { shape, progress } of warnings) {
        // The last fifth before the strike flickers.
        const soon = progress > 0.8 && Math.floor(t * 16) % 2 === 0;
        const whole = hazardPolygons(shape);
        for (const polygon of whole) view.poly(polygon.flat()).fill({ color: RED, alpha: soon ? 0.2 : 0.08 });
        for (const polygon of hazardPolygons(shape, Math.max(0.02, progress))) view.poly(polygon.flat()).fill({ color: RED, alpha: 0.18 });
        for (const polygon of whole) {
          dashes(view, polygon, (t * 46) % STRIDE);
          view.stroke({ color: RED, width: 3 });
        }
      }
    },
  };
}
