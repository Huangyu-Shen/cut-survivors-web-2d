// Puts the modules together: scenes, the fixed-step loop and the checks' hook.

import { createSound } from '../audio';
import { SEED, TUNING, VOLUME } from '../content';
import { STEP, makeFixedStep, makeRng } from '../core';
import { newState, update, type State } from '../game';
import { audioContext, clock, install, manual, params, seedFrom } from '../hook';
import { createKeyboard } from '../platform';
import { createStage, type Screen } from '../render';

const CONTROLS = ['Arrows: move', 'P: pause', 'M: mute'];
// npm run package sets it, so a friend's feedback can be matched to a file.
const BUILD: string = import.meta.env.VITE_BUILD_LABEL || 'dev';

/**
 * Starts the game on the page's #game canvas. With ?manual=1 the loop stays
 * stopped, and window.game.step() moves the game one step at a time.
 *
 * @example
 * void startGame();
 */
export async function startGame(): Promise<void> {
  document.documentElement.dataset.build = BUILD;
  const sound = createSound(VOLUME, audioContext);
  const keys = createKeyboard(() => sound.unlock());

  let state: State = newState(), rng = makeRng(seedFrom(SEED));
  function reset(): void {
    rng = makeRng(seedFrom(SEED)); // every gameplay random call reads rng(), never Math.random
    state = newState();
  }

  const scenes: Record<Screen, (dt: number) => void> = {
    title() {
      if (keys.pressed('Enter') || keys.pressed('Space')) { reset(); sound.tone(440, 0.1); scene = 'play'; }
    },
    play(dt) {
      if (keys.pressed('KeyP') || keys.pressed('Escape')) { scene = 'pause'; return; }
      const dx = (keys.held('ArrowRight') ? 1 : 0) - (keys.held('ArrowLeft') ? 1 : 0);
      const dy = (keys.held('ArrowDown') ? 1 : 0) - (keys.held('ArrowUp') ? 1 : 0);
      update(state, { dx, dy }, TUNING, dt);
    },
    pause() {
      if (keys.pressed('KeyP') || keys.pressed('Escape')) scene = 'play';
    },
  };
  const asked = params.get('scene');
  let scene: Screen = asked && Object.hasOwn(scenes, asked) ? (asked as Screen) : 'title';

  function step(): void {
    if (keys.pressed('KeyM')) sound.toggleMute();
    scenes[scene](STEP);
    keys.endStep();
  }

  const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
  const stage = await createStage(canvas, { title: document.title, controls: CONTROLS, build: BUILD });

  const advance = makeFixedStep(step);
  let lastFrame = clock.now(), stepping = false; // stepping: a frame window.game.step() asked for
  stage.onFrame(seconds => {
    lastFrame = clock.now();
    if (manual) { if (stepping) step(); } // each window.game.step() is one frame of exactly STEP
    else advance(seconds);
    stage.show(scene, state);
  });
  let frameTime = 0;
  install({
    get scene() { return scene; },
    get state() { return state; },
    press: keys.press,
    hold: keys.hold,
    // A real frame with its time moved on by exactly one STEP; it is drawn on
    // every frame it runs, so draw=false is not separate here.
    step(n = 1) {
      stepping = true;
      try { for (let i = 0; i < n; i++) { frameTime += STEP * 1000; stage.frame(frameTime); } }
      finally { stepping = false; }
    },
  });

  stage.show(scene, state);
  stage.render();
  if (manual) return; // ?manual=1: the loop stays stopped; only window.game.step() moves the game
  stage.start();
  // A headless browser on a time budget runs timers but almost no animation frames, so a
  // screenshot after its wait would show the first frame. A timer runs one frame when
  // none has come for 100 ms on a visible page; a hidden tab stays paused.
  setInterval(() => {
    if (document.visibilityState === 'visible' && clock.now() - lastFrame > 0.1) stage.frame();
  }, 50);
}
