// Feedback on the whole picture: shaking and the torn red edge when hurt.
import { Container, Graphics } from 'pixi.js';
import { RED, rough, type Point } from '../../core';

export interface Camera {
  /** Draw above the world; it does not shake. */
  frame: Container;
  /** strength 0 to 1; shakes add up and die out. */
  shake(strength: number): void;
  hurt(): void;
  /** Turns screen shake on/off; disabling clears the current shake but keeps the red edge (plan U6/KTD6). */
  configure(options: { shake: boolean }): void;
  /** Current shake energy, 0 to 1, for checks. */
  trauma(): number;
  /** Moves the world by the shake and fades the red edge. */
  update(world: Container, dt: number): void;
}

export function makeCamera(width: number, height: number): Camera {
  const frame = new Graphics();
  // A ragged band along each side, thin enough to leave the fight readable.
  const band = (points: Point[]) => frame.poly(rough(points, 11).flat()).fill(RED);
  band([[-20, -20], [width + 20, -20], [width - 60, 22], [60, 30]]);
  band([[-20, height + 20], [width + 20, height + 20], [width - 60, height - 28], [60, height - 20]]);
  band([[-20, -20], [28, 50], [20, height - 50], [-20, height + 20]]);
  band([[width + 20, -20], [width - 22, 50], [width - 30, height - 50], [width + 20, height + 20]]);
  frame.alpha = 0;
  let trauma = 0, red = 0, t = 0, shakeOn = true;
  return {
    frame,
    shake(strength) { if (shakeOn) trauma = Math.min(1, trauma + strength); },
    hurt() {
      red = 1;
      if (shakeOn) trauma = Math.min(1, trauma + 0.45);
    },
    configure(options) {
      shakeOn = options.shake;
      if (!shakeOn) trauma = 0;
    },
    trauma: () => trauma,
    update(world, dt) {
      t += dt;
      trauma = Math.max(0, trauma - dt * 1.8);
      red = Math.max(0, red - dt * 2.6);
      const far = trauma * trauma * 22;
      world.position.set(Math.sin(t * 91) * far, Math.cos(t * 77) * far);
      frame.alpha = red * 0.8;
    },
  };
}
