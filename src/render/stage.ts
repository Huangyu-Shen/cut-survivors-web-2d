// The screen, drawn with PixiJS at the field's size; the page scales the canvas.
// Reads the game's state and never changes it.

import { Application, Container, Graphics, Text } from 'pixi.js';
import { FIELD, type State } from '../game';

const PIXEL = true; // pixel looks: whole-number scale, no smoothing; set false otherwise
const FONT = 'sans-serif';
const DIGITS = 'Consolas, monospace'; // 6, 8 and 0 stay apart at this size

/** Which screen is up. */
export type Screen = 'title' | 'play' | 'pause';

/** The words on the title screen. */
export interface Words {
  title: string;
  controls: readonly string[];
  /** Which build this is, small at the bottom. */
  build: string;
}

/** The drawn screen and the frame loop PixiJS runs for it. */
export interface Stage {
  /** Runs on every frame, before it is drawn, with the seconds since the last one. */
  onFrame(run: (seconds: number) => void): void;
  /** Puts the screen and state on the stage; the next frame shows them. */
  show(screen: Screen, state: State): void;
  /** Draws now, outside the loop. */
  render(): void;
  /** Starts the frame loop. */
  start(): void;
  /** Runs one frame, at the given time in milliseconds or now. */
  frame(time?: number): void;
}

/**
 * Sets up the canvas. The frame loop stays stopped until start().
 *
 * @example
 * const stage = await createStage(canvas, { title: 'Cut Survivor', controls: ['P: pause'], build: 'dev' });
 * stage.onFrame(() => stage.show('play', state));
 * stage.start();
 */
export async function createStage(canvas: HTMLCanvasElement, words: Words): Promise<Stage> {
  const W = FIELD.w, H = FIELD.h;
  const app = new Application();
  await app.init({ canvas, width: W, height: H, background: '#000000', resolution: 1, antialias: !PIXEL, autoStart: false });
  const label = (x: number, y: number, s: string, size: number, c = '#ffffff', font = FONT): Text => {
    const t = new Text({ text: s, style: { fontFamily: font, fontSize: size, fill: c } });
    t.anchor.set(0.5); t.position.set(x, y); return t;
  };
  const square = new Graphics().rect(0, 0, FIELD.size, FIELD.size).fill('#44ccff');
  const score = new Text({ text: '', style: { fontFamily: FONT, fontSize: 8, fill: '#ffffff' } });
  score.position.set(8, 4);
  const menu = new Container();
  menu.addChild(label(W / 2, H / 3, words.title, 16), ...words.controls.map((c, i) => label(W / 2, H / 2 + i * 11, c, 8, '#cccccc')),
    label(W / 2, H - 26, 'Enter to start', 8), label(W / 2, H - 9, words.build, 10, '#aaaaaa', DIGITS));
  const paused = label(W / 2, H / 2, 'Paused', 12);
  app.stage.addChild(square, score, menu, paused);

  function fit(): void { // fills the window at any size and pixel ratio
    const k = Math.min(innerWidth / W, innerHeight / H);
    const s = PIXEL ? Math.max(1, Math.floor(k)) : k;
    canvas.style.width = `${Math.round(W * s)}px`; canvas.style.height = `${Math.round(H * s)}px`;
    canvas.style.marginTop = `${Math.max(0, Math.floor((innerHeight - H * s) / 2))}px`;
    canvas.style.imageRendering = PIXEL ? 'pixelated' : 'auto';
  }
  addEventListener('resize', fit); fit();

  return {
    // PixiJS adds its drawing to the same ticker, after the callbacks added here.
    onFrame(run) { app.ticker.add(t => run(t.deltaMS / 1000)); },
    show(screen, state) {
      square.position.set(Math.round(state.x), Math.round(state.y)); square.visible = screen !== 'title';
      score.text = `${state.score}`; score.visible = screen !== 'title';
      menu.visible = screen === 'title'; paused.visible = screen === 'pause';
    },
    render() { app.render(); },
    start() { app.ticker.start(); },
    frame(time) { app.ticker.update(time); },
  };
}
