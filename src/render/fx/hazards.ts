// Warnings on the table: a faint red area, the inside growing until it strikes,
// and a dashed edge marching around it.
import { Graphics } from 'pixi.js';
import { hazardPolygons, type Hazard, type Point } from '../../core';
import { ENEMY } from '../../content';

/** A warning and how far it is toward striking, from 0 to 1. */
export interface Warning {
  shape: Hazard;
  progress: number;
  /** Palette colour for special pairs (KTD12); defaults to the warning red. */
  color?: string;
  /** A charge corridor: draw the round end caps and the direction arrow the capsule hitbox uses. */
  dash?: boolean;
}
export interface Hazards { view: Graphics; draw(warnings: readonly Warning[], dt: number): void }

/** The two round end caps of a line: at the start and at `x + cos(angle)·length`. */
export function dashCaps(shape: Hazard): { x: number; y: number; r: number }[] {
  if (shape.kind !== 'line') return [];
  return [
    { x: shape.x, y: shape.y, r: shape.width / 2 },
    { x: shape.x + Math.cos(shape.angle) * shape.length, y: shape.y + Math.sin(shape.angle) * shape.length, r: shape.width / 2 },
  ];
}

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
      for (const { shape, progress, color: tint, dash } of warnings) {
        // The last fifth before the strike flickers.
        const soon = progress > 0.8 && Math.floor(t * 16) % 2 === 0;
        const color = tint ?? ENEMY.warning;
        const whole = hazardPolygons(shape);
        for (const polygon of whole) view.poly(polygon.flat()).fill({ color, alpha: soon ? 0.2 : 0.08 });
        for (const polygon of hazardPolygons(shape, Math.max(0.02, progress))) view.poly(polygon.flat()).fill({ color, alpha: 0.18 });
        for (const polygon of whole) {
          dashes(view, polygon, (t * 46) % STRIDE);
          view.stroke({ color, width: 3 });
        }
        if (dash) {
          // The render boundary is the same capsule the rules test: two round caps plus an arrow.
          for (const cap of dashCaps(shape)) view.circle(cap.x, cap.y, cap.r).fill({ color, alpha: soon ? 0.2 : 0.08 }).stroke({ color, width: 3 });
          if (shape.kind === 'line') {
            const ax = shape.x + Math.cos(shape.angle) * shape.length * 0.72;
            const ay = shape.y + Math.sin(shape.angle) * shape.length * 0.72;
            const nx = Math.cos(shape.angle), ny = Math.sin(shape.angle);
            const size = Math.min(16, Math.max(9, shape.width * 0.55));
            view.poly([
              ax + nx * size, ay + ny * size,
              ax - nx * size * 0.5 - ny * size * 0.65, ay - ny * size * 0.5 + nx * size * 0.65,
              ax - nx * size * 0.5 + ny * size * 0.65, ay - ny * size * 0.5 - nx * size * 0.65,
            ]).fill({ color, alpha: 0.7 });
          }
        }
      }
    },
  };
}
