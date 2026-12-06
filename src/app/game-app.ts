// Puts the modules together: title/stance/play scenes, the fixed-step loop,
// DOM sheets and the checks' hook. Game rules stay in src/game.

import { createSound } from '../audio';
import { CHARACTERS, LAYERS, SEED, VOLUME, XP_CURVE, allCards, ENEMIES } from '../content';
import { SHAPES, STEP, makeFixedStep } from '../core';
import { createRun, currentLayer, stepRun, xpFor, type Run } from '../game';
import { audioContext, clock, install, manual, params, seedFrom } from '../hook';
import { createKeyboard, createPointerMove } from '../platform';
import { createStage, type Screen } from '../render';
import { makeHud, makeStage, showSheet, showStance, type HudView, type SlotView } from '../ui';

// npm run package sets it, so a friend's feedback can be matched to a file.
const BUILD: string = import.meta.env.VITE_BUILD_LABEL || 'dev';
const HOLD_MOVE = true; // U13 persists this setting; default is on per R27.
const CARDS_TABLE = allCards();
/** Card shapes in the HUD: cards carry no art of their own yet, so one is picked from the id. */
const SHAPE_NAMES = (Object.keys(SHAPES) as (keyof typeof SHAPES)[]).filter(name => name !== 'hero' && name !== 'boss');
const hashId = (id: string): number => [...id].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) >>> 0, 7);

/**
 * Starts the game on the page's #game canvas. With ?manual=1 the loop stays
 * stopped, and window.game.step() moves the game one fixed step at a time.
 */
export async function startGame(): Promise<void> {
  document.documentElement.dataset.build = BUILD;
  const sound = createSound(VOLUME, audioContext);
  const keys = createKeyboard(() => sound.unlock());
  const ui = makeStage(document.body);
  const hud = makeHud(ui.root);
  hud.root.style.display = 'none';

  const seed = seedFrom(SEED);
  let run = createRun({ character: CHARACTERS[0]!, layers: LAYERS, seed, xpCurve: XP_CURVE, cards: CARDS_TABLE, enemies: ENEMIES });
  let scene: Screen = 'title';
  let modal = false;
  /** Increments whenever navigation invalidates a sheet still animating out. */
  let generation = 0;

  function newRun(character = CHARACTERS[0]!): Run {
    run = createRun({ character, layers: LAYERS, seed, xpCurve: XP_CURVE, cards: CARDS_TABLE, enemies: ENEMIES });
    return run;
  }

  const pointer = createPointerMove({
    canvas: document.querySelector<HTMLCanvasElement>('#game')!,
    window,
    enabled: () => HOLD_MOVE && !modal && scene === 'play' && !run.clock.paused && run.phase !== 'settlement',
  });

  function hudView(): HudView {
    const p = run.player, layer = currentLayer(run);
    const minutes = Math.floor(run.t / 60), seconds = Math.floor(run.t % 60);
    return {
      clock: `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`,
      layerName: layer.name,
      level: run.level,
      xp: xpFraction(),
      hp: p.hp, maxHp: p.maxHp, shield: p.shield,
      gold: run.gold, cuts: run.cuts,
      attack: slots('attack'), support: slots('support'), pointers: [],
    };
  }

  /** Progress inside the current level, 0 to 1. */
  function xpFraction(): number {
    const from = xpFor(run, run.level), to = xpFor(run, run.level + 1);
    return to > from ? Math.max(0, Math.min(1, (run.xp - from) / (to - from))) : 0;
  }

  /** The held cards of one kind, as the HUD shows them. */
  function slots(kind: 'attack' | 'support'): SlotView[] {
    return run.cardStates.filter(s => s.card.slot === kind).map(s => ({
      name: s.card.name,
      level: s.level + 1,
      shape: SHAPE_NAMES[hashId(s.card.id) % SHAPE_NAMES.length]!,
      sealed: run.cards.sealed.includes(s.card.id),
      detail: s.card.text,
    }));
  }

  function draw(): void {
    const inRun = scene === 'play' || scene === 'pause' || scene === 'settlement';
    hud.root.style.display = inRun && run.phase !== 'settlement' ? '' : 'none';
    if (inRun) hud.update(hudView());
    stage?.show(scene, run);
  }

  /** Removes any leftover sheets when navigation is invalidated. */
  function clearSheets(): void {
    ui.root.querySelectorAll('.screen').forEach(node => node.remove());
  }

  async function showTitle(): Promise<void> {
    const ticket = ++generation;
    clearSheets();
    scene = 'title';
    modal = true;
    run.clock.paused = true;
    pointer.release();
    draw();
    const pick = await showSheet(ui.root, {
      title: 'Cut Survivor',
      subtitle: '剪纸幸存者 · 第一次朋友试玩',
      buttons: ['开始游戏'],
      rows: [
        ['操作', 'WASD / 方向键 · 按住左键朝光标移动'],
        ['暂停', 'P / Esc　·　M 静音'],
        ['版本', BUILD],
      ],
    });
    if (ticket !== generation || !('button' in pick)) return;
    modal = false;
    await chooseStance();
  }

  async function chooseStance(): Promise<void> {
    const ticket = ++generation;
    scene = 'stance';
    modal = true;
    run.clock.paused = true;
    pointer.release();
    const character = await showStance(ui.root, CHARACTERS);
    if (ticket !== generation) return;
    modal = false;
    newRun(character);
    scene = 'play';
    run.clock.paused = false;
    sound.tone(440, 0.1);
    draw();
  }

  /** Closes the pause sheet through the same path as its Continue button. */
  async function resumeGame(): Promise<void> {
    if (scene !== 'pause' || !modal) return;
    const button = ui.root.querySelectorAll<HTMLButtonElement>('.screen button')[0];
    button?.click();
  }

  async function pauseGame(): Promise<void> {
    if (scene !== 'play' || modal) return;
    const ticket = ++generation;
    scene = 'pause';
    modal = true;
    run.clock.paused = true;
    run.player.vx = 0;
    run.player.vy = 0;
    pointer.release();
    draw();
    const pick = await showSheet(ui.root, {
      title: '先歇一下',
      subtitle: '战斗已经停住',
      buttons: ['继续', '结束这一局'],
      rows: [['姿态', run.character.name], ['层级', currentLayer(run).name], ['存活时间', hudView().clock]],
    });
    if (ticket !== generation) return;
    modal = false;
    if ('button' in pick && pick.button === 1) endRun();
    else {
      scene = 'play';
      run.clock.paused = false;
      pointer.release();
      draw();
    }
  }

  function endRun(): void {
    const ticket = ++generation;
    scene = 'settlement';
    modal = true;
    run.phase = 'settlement';
    run.clock.paused = true;
    pointer.release();
    draw();
    void showSheet(ui.root, {
      title: '这一局先到这里',
      subtitle: `生存 ${hudView().clock}　·　${currentLayer(run).name}`,
      buttons: ['再来一局', '回到标题'],
      rows: [['姿态', run.character.name], ['等级', String(run.level)], ['击杀', String(run.kills)]],
    }).then(pick => {
      if (ticket !== generation || !('button' in pick)) return;
      modal = false;
      if (pick.button === 0) void chooseStance();
      else void showTitle();
    });
  }

  /** Keyboard activation for the title's only primary button. */
  function activateTitle(): void {
    const button = ui.root.querySelector<HTMLButtonElement>('.screen .hit');
    button?.click();
  }

  function step(): void {
    if (keys.pressed('KeyM')) sound.toggleMute();
    if (scene === 'title') {
      const active = document.activeElement;
      const onControl = active instanceof Element && !!active.closest('button, a, input, select, textarea');
      // A focused button handles Enter/Space natively; clicking it again here
      // would start two title transitions from one key press.
      if (!onControl && (keys.pressed('Enter') || keys.pressed('Space'))) activateTitle();
    } else if (scene === 'play') {
      if (keys.pressed('KeyP') || keys.pressed('Escape')) { keys.endStep(); void pauseGame(); return; }
      stepRun(run, pointer.input(keys), STEP);
      stage?.fire(run);
      if (run.phase === 'settlement') endRun(); // the hero fell
    } else if (scene === 'pause' && (keys.pressed('KeyP') || keys.pressed('Escape'))) {
      keys.endStep();
      void resumeGame();
      return;
    }
    keys.endStep();
    draw();
  }

  const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
  const stage = await createStage(canvas);
  const advance = makeFixedStep(step);
  let lastFrame = clock.now();
  stage.onFrame(() => {
    const now = clock.now();
    const seconds = Math.max(0, now - lastFrame);
    lastFrame = now;
    if (!manual) {
      advance(seconds);
      stage.animate(seconds, run);
    }
    draw();
  });

  install({
    get scene() { return scene; },
    get state() { return run; },
    press: keys.press,
    hold: keys.hold,
    step(n = 1, shouldDraw = true) {
      for (let i = 0; i < n; i++) step();
      if (shouldDraw) { draw(); stage.render(); }
    },
  });

  // Losing focus is an automatic pause, never a silent death while away.
  window.addEventListener('blur', () => { if (scene === 'play' && !modal) void pauseGame(); });

  const asked = params.get('scene');
  if (asked === 'play') {
    newRun();
    scene = 'play';
    modal = false;
    run.clock.paused = false;
  } else if (asked === 'pause') {
    newRun();
    scene = 'play';
    modal = false;
    run.clock.paused = false;
    void pauseGame();
  } else if (asked === 'settlement') {
    newRun();
    endRun();
  } else if (asked === 'stance') {
    void chooseStance();
  } else {
    void showTitle();
  }

  draw();
  stage.render();
  if (manual) return;
  stage.start();
}
