// The BOSS's inward pull, drawn as what the hero has to read: a bold outer ring
// that marks where the pull stops, and chevrons streaming toward the middle.
import { Graphics } from 'pixi.js';
import { CARD, regular } from '../../core';
import { ENEMY } from '../../content';

/** One pull to draw, and how far its warning has run, 0 to 1. */
export interface PullFlow { cx: number; cy: number; radius: number; strength: number; progress: number }

export interface Pulls { view: Graphics; draw(pulls: readonly PullFlow[], dt: number): void }

const ARMS = 14;
const STREAMS_PER_ARM = 2;

export function makePulls(): Pulls {
  const view = new Graphics();
  let t = 0;
  return {
    view,
    draw(pulls, dt) {
      t += dt;
      view.clear();
      for (const p of pulls) {
        const grow = 0.35 + 0.65 * p.progress;
        // The boundary: a faint pad, a card-coloured under-ring and a warning-family edge.
        const ring = regular(36, p.radius).flatMap(([x, y]) => [x + p.cx, y + p.cy]);
        view.poly(ring).fill({ color: ENEMY.zone, alpha: 0.06 * grow });
        view.poly(ring).stroke({ color: CARD, width: 10, alpha: 0.7 });
        view.poly(ring).stroke({ color: ENEMY.zone, width: 5, alpha: 0.9 });
        // The flow: chevrons slide from the edge to the middle, tips toward the centre.
        const speed = 0.45 + Math.min(1.2, p.strength / 400);
        for (let a = 0; a < ARMS; a++) {
          const angle = (a / ARMS) * Math.PI * 2 + 0.2;
          for (let s = 0; s < STREAMS_PER_ARM; s++) {
            const k = (t * speed + s / STREAMS_PER_ARM + (a % 3) / 9) % 1, far = p.radius * (0.96 - k * 0.8);
            const x = p.cx + Math.cos(angle) * far, y = p.cy + Math.sin(angle) * far;
            const toward = angle + Math.PI, size = 11 + 8 * (1 - k), alpha = Math.min(1, k * 5, (1 - k) * 3) * (0.35 + 0.65 * grow);
            const wing = (side: number): [number, number] => [x - Math.cos(toward + side * 0.55) * size, y - Math.sin(toward + side * 0.55) * size];
            view.moveTo(...wing(1)).lineTo(x, y).lineTo(...wing(-1)).stroke({ color: ENEMY.zone, width: 4, alpha, join: 'miter' });
          }
        }
      }
    },
  };
}
