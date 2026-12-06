// The battle canvas and its camera. The 1600×900 logical view follows the hero
// over an unbounded table; the DOM UI layer scales itself independently.
import type { Run } from '../game';
import { createFxStage, makeHero, type FxStage, type Hero } from './fx';

/** Which app-level screen is up. */
export type Screen = 'title' | 'stance' | 'play' | 'pause' | 'settlement';

/** The words on the simple title screen. */
export interface Words {
  title: string;
  controls: readonly string[];
  /** Which build this is, small at the bottom. */
  build: string;
}

/** The drawn battle and the frame loop PixiJS runs for it. */
export interface Stage {
  /** Runs on every frame, before it is drawn, with seconds since the last one. */
  onFrame(run: (seconds: number) => void): void;
  /** Positions the camera and hero from the authoritative run state. */
  show(screen: Screen, state: Run): void;
  /** Advances the hero's paper animation by real frame seconds. */
  animate(dt: number, state: Run): void;
  /** Draws now, outside the loop. */
  render(): void;
  /** Starts the frame loop. */
  start(): void;
}

/**
 * Sets up the canvas at 1600×900. The frame loop stays stopped until start().
 * Title, stance and pause screens are DOM UI; this draws the battle table.
 */
export async function createStage(canvas: HTMLCanvasElement, _words: Words): Promise<Stage> {
  const W = 1600, H = 900;
  const fx: FxStage = await createFxStage(canvas, W, H);
  const hero: Hero = makeHero();
  fx.above.addChild(hero.view);

  function show(_screen: Screen, state: Run): void {
    const p = state.player;
    fx.field.position.set(W / 2 - p.x, H / 2 - p.y);
    fx.ground.tilePosition.set(p.x, p.y);
    hero.view.position.set(p.x, p.y);
    hero.update({ vx: p.vx, vy: p.vy, hp: p.hp, maxHp: p.maxHp, shield: p.shield, safe: p.safeFor > 0 }, 0);
  }

  return {
    onFrame(run) { fx.onFrame(run); },
    show,
    animate(dt, state) {
      const p = state.player;
      hero.update({ vx: p.vx, vy: p.vy, hp: p.hp, maxHp: p.maxHp, shield: p.shield, safe: p.safeFor > 0 }, dt);
    },
    render() { fx.render(); },
    start() { fx.start(); },
  };
}
