// The stress page: the real battle pipeline at full screen, a panel with frame
// rate and the time each part takes, and a measured run that ends in a result.
//
//   ?run=1       measure as soon as the page is up
//   ?expect=x    the graphics card the run is meant to measure (a word of its name)
//   ?manual=1    the loop does not run; only window.game.step() moves the battle
//   ?field=empty no stress load: the plain starting field, for checks that read pixels
//   ?hud=1       mounts the game's DOM HUD and the damage ranking (value style) over the battle
//   ?skills=1    adds the M3 skill cards (fireball, boomerang, verdict, strike) to the build
//
// Arrows move the hero outside a measured run; Enter starts one; S saves its result.
// The battle it drives is the shipped one (createRun + createStage), not a stand-in.

import settings from '../../../data/devtools_stress.json';
import { CHARACTERS, STATS_VIEW } from '../../content';
import { STEP, makeFixedStep } from '../../core';
import { createRun, currentLayer, isAttachment, stepRun, type Run } from '../../game';
import { install, manual, params } from '../../hook';
import { createKeyboard } from '../../platform';
import { createStage } from '../../render';
import { battleHudView, buildRunConfig, createDamageHud, createPerfMonitor } from '../../app';
import { makeHud, makeStage } from '../../ui';
import { judge, type Rules, type Verdict } from './judge';
import { keepLoad, loadRun, type LoadCounts } from './load';
import { makePacer } from './pace';

const PARTS = ['sim', 'fx', 'draw', 'render'] as const;
type Part = (typeof PARTS)[number];
const NAMES: Record<Part, string> = { sim: '模拟', fx: '特效', draw: '画面更新', render: '提交绘制' };
const PANEL_SECONDS = 0.5;
/** A frame this close to one step long runs exactly one step, so refresh wobble never gives 0 then 2. */
const SNAP_SECONDS = 0.002;
/** The logical battle size the canvas is fitted from. */
const VIRTUAL_W = 1600, VIRTUAL_H = 900;

/** A measured run's result, also on window.stressResult. */
export interface Result extends Verdict {
  gpu: string;
  renderer: string;
  canvas: { width: number; height: number };
  /** Milliseconds each part took in a measured frame: average and the slowest 1% line. */
  parts: Record<string, { average: number; p99: number }>;
  onField: Record<string, number>;
  kills: number;
  rules: Rules;
  /** The player's large effects over the measured frames (Area G R8). */
  effects: { peakBig: number; meanBig: number; budgetHits: number; nearAlphaMean: number; created: number };
  /** The measured page runs the shipped battle draw, not the old demo horde. */
  pipeline: 'main-stage';
}

declare global {
  interface Window { stressResult?: Result }
}

const LOAD: LoadCounts = {
  normals: settings.load.normals, elites: settings.load.elites, foe_shots: settings.load.foe_shots,
  xp: settings.load.xp, warnings: settings.load.warnings,
  hostile_summons: settings.load.hostile_summons, hostile_cards: settings.load.hostile_cards,
};
const RULES: Rules = {
  warmupSeconds: settings.measure.warmup_seconds, seconds: settings.measure.seconds,
  minFps: settings.pass.min_fps, slowMs: settings.pass.slow_ms, slowShare: settings.pass.slow_share,
  hitchMs: settings.pass.hitch_ms, hitches: settings.pass.hitches, longestMs: settings.pass.longest_ms,
  softwareRenderers: settings.pass.software_renderers,
};
// `?skills=1` measures the same field with the M3 skill cards added, so their new
// geometry and trails are held to the same frame budget as the default build.
const BUILD: readonly string[] = params.get('skills') === '1' ? [...settings.build, ...settings.skill_build] : settings.build;
/** The measured route: a square, one leg each way. */
const LEGS = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }] as const;
const LEG_STEPS = Math.round(settings.route.leg_seconds / STEP);
// Room for every frame of a run, so measuring allocates nothing.
const ROOM = Math.ceil((RULES.warmupSeconds + RULES.seconds + 5) * settings.frame.per_second);

export async function startStress(): Promise<void> {
  document.documentElement.dataset.page = 'cut-survivor-stress';
  const config = buildRunConfig(settings.seed);
  // The load's 150 enemy shots and 3 warnings are drawn over the player's effects, so a
  // pixel check on those effects needs a field without them.
  const empty = params.get('field') === 'empty';
  const fresh = (): Run => {
    const run = createRun({ character: CHARACTERS[0]!, ...config });
    if (!empty) loadRun(run, config.cards, LOAD, BUILD);
    return run;
  };
  let state = fresh();
  const keys = createKeyboard(() => {});
  const canvas = document.querySelector<HTMLCanvasElement>('#stage')!;
  const panel = document.querySelector<HTMLElement>('#panel')!;
  const stage = await createStage(canvas);
  // The same effect switches the game exposes, settable from the URL for measurements.
  stage.configure({ screenShake: params.get('shake') !== '0', damageNumbers: params.get('numbers') !== '0' });
  // The DOM layer the game draws over the battle, so its cost is measured too.
  const dom = params.get('hud') === '1' ? (() => {
    const hud = makeHud(makeStage(document.body).root);
    return { hud, damage: createDamageHud(hud.root) };
  })() : undefined;
  // The same frame recorder the game runs, fed from this page's own loop while
  // the DOM HUD is mounted, so its corner readout costs what the real one does.
  const perf = createPerfMonitor(STATS_VIEW.perf);
  perf.setEnabled(dom !== undefined, 0);

  let phase: 'free' | 'measuring' | 'done' = 'free';
  let steps = 0;
  const gaps = new Float64Array(ROOM);
  const times = Object.fromEntries(PARTS.map(p => [p, new Float64Array(ROOM)])) as Record<Part, Float64Array>;
  let frames = 0, elapsed = 0;
  // Running sums over the measured frames, so recording allocates nothing.
  let counted = 0, peakBig = 0, bigSum = 0, hitsBefore = 0, nearFrames = 0, nearSum = 0;
  const spent = Object.fromEntries(PARTS.map(p => [p, 0])) as Record<Part, number>; // this frame
  let verdict: Result | undefined;
  // The panel's running averages.
  let panelSeconds = 0, panelFrames = 0, panelLongest = 0, panelNow = false;
  const panelSpent = Object.fromEntries(PARTS.map(p => [p, 0])) as Record<Part, number>;

  function begin(): void {
    state = fresh();
    dom?.damage.reset();
    perf.reset();
    perf.setEnabled(dom !== undefined, 0);
    phase = 'measuring'; steps = 0; frames = 0; elapsed = 0; verdict = undefined; window.stressResult = undefined;
    counted = 0; peakBig = 0; bigSum = 0; nearFrames = 0; nearSum = 0; hitsBefore = stage.stats().effects.hits;
    stage.show('play', state);
  }

  let mark = 0;
  function passed(part: Part): void {
    const now = performance.now();
    spent[part] += now - mark;
    mark = now;
  }

  function step(): void {
    if (keys.pressed('Enter') && phase !== 'measuring') begin();
    if (keys.pressed('KeyS') && verdict) save(verdict);
    const arrows = {
      x: (keys.held('ArrowRight') ? 1 : 0) - (keys.held('ArrowLeft') ? 1 : 0),
      y: (keys.held('ArrowDown') ? 1 : 0) - (keys.held('ArrowUp') ? 1 : 0),
    };
    const move = phase === 'measuring' ? LEGS[Math.floor(steps / LEG_STEPS) % LEGS.length]! : arrows;
    mark = performance.now();
    stage.snapshot(state);
    stepRun(state, move, STEP);
    dom?.damage.sample(state);
    if (!empty) keepLoad(state, LOAD, config.cards);
    passed('sim');
    steps++;
    keys.endStep();
  }

  const advance = makeFixedStep(step);
  const injected: [kind: number, x: number, y: number, value: number][] = [];
  function frame(seconds: number, run: () => number): void {
    for (const p of PARTS) spent[p] = 0;
    const alpha = run();
    mark = performance.now();
    for (const event of injected.splice(0)) state.events.push(...event);
    stage.fire(state);
    // This page owns the loop, so it ages the effects as the game's frame loop would:
    // after the step's new ones have started, before the draw.
    stage.tickEffects(seconds);
    state.events.clear();
    passed('fx');
    stage.animate(seconds, state);
    stage.show('play', state, [], alpha);
    if (dom) {
      perf.sample({
        // This page is always painting, so the corner readout keeps pace with the
        // panel below even after the measurement has ended.
        now: performance.now() / 1000, gameSeconds: state.t, playing: true,
        enemies: state.enemies.enemies.length, layer: currentLayer(state).name, boss: state.phase === 'boss',
      });
      const fps = perf.displayFps();
      dom.hud.update({ ...battleHudView(state), leftInset: dom.damage.reach('values'), ...(fps === null ? {} : { fps }) });
      dom.damage.update(state, 'values', 0.5);
    }
    passed('draw');
    stage.render();
    passed('render');
  }

  function report(seconds: number): void {
    panelSeconds += seconds; panelFrames++; panelLongest = Math.max(panelLongest, seconds);
    for (const p of PARTS) panelSpent[p] += spent[p];
    if (panelSeconds < PANEL_SECONDS && !panelNow) return;
    panelNow = false;
    const batch = stage.stats().batch;
    const lines = [
      `帧数 ${(panelFrames / panelSeconds).toFixed(1)}   最长间隔 ${(panelLongest * 1000).toFixed(1)} 毫秒`,
      ...PARTS.map(p => `${NAMES[p]}  ${(panelSpent[p] / panelFrames).toFixed(2)} 毫秒`),
      `小怪 ${crowdCount()}  精英 ${eliteCount()}  敌弹 ${state.enemyShots.length}  经验 ${state.pickups.length}  召唤 ${state.summons.length}（敌方 ${state.summons.filter(s => s.fromCut === true).length}）`,
      `合批 人群 ${batch.crowd}  掉落 ${batch.loot}  敌弹 ${batch.foeShots}  闪白 ${batch.flash}  增长 ${batch.overflow}  残留 ${batch.leaks}`,
      `画面 ${canvas.width}×${canvas.height}`,
      stage.gpu(),
      status(),
    ];
    panel.textContent = lines.join('\n');
    panelSeconds = 0; panelFrames = 0; panelLongest = 0;
    for (const p of PARTS) panelSpent[p] = 0;
  }

  function status(): string {
    if (phase === 'free') return '方向键移动，回车开始测量';
    if (phase === 'measuring') return `测量中 ${Math.floor(elapsed)} / ${RULES.warmupSeconds + RULES.seconds} 秒`;
    const v = verdict!;
    return [v.passed ? '结果：通过' : v.valid ? '结果：不通过' : '结果：不算数', ...v.invalid, ...v.failures, `平均 ${v.fps.toFixed(1)} 帧，S 保存结果`].join('\n');
  }

  function record(gap: number): void {
    if (phase !== 'measuring' || frames >= ROOM) return;
    gaps[frames] = gap * 1000;
    for (const p of PARTS) times[p][frames] = spent[p];
    frames++; elapsed += gap;
    const effects = stage.stats().effects;
    if (elapsed <= RULES.warmupSeconds) hitsBefore = effects.hits;
    else {
      counted++;
      peakBig = Math.max(peakBig, effects.big);
      bigSum += effects.big;
      if (effects.nearCount) { nearFrames++; nearSum += effects.nearAlpha; }
    }
    if (elapsed >= RULES.warmupSeconds + RULES.seconds || frames === ROOM) finish();
  }

  function finish(): void {
    // The canvas must fill the whole screen, so the target is the screen itself, not the window.
    const k = Math.min(screen.width / VIRTUAL_W, screen.height / VIRTUAL_H) * devicePixelRatio;
    const size = { width: canvas.width, height: canvas.height };
    const gpu = stage.gpu();
    const judged = judge(gaps.subarray(0, frames), RULES, {
      expect: params.get('expect') ?? '', gpu, renderer: gpu, canvas: size,
      screen: { width: Math.round(VIRTUAL_W * k), height: Math.round(VIRTUAL_H * k) },
    });
    // The parts of the measured frames only: the warm-up is left out.
    let first = 0;
    for (let t = 0; first < frames && (t += gaps[first]!) <= RULES.warmupSeconds * 1000; first++);
    const parts = Object.fromEntries(PARTS.map(p => {
      const list = times[p].slice(first, frames).sort();
      const average = list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0;
      return [p, { average, p99: list[Math.floor(list.length * 0.99)] ?? 0 }];
    }));
    verdict = {
      ...judged, gpu, renderer: gpu, canvas: size, parts, rules: RULES, kills: state.kills,
      onField: { ...summary() }, pipeline: 'main-stage',
      effects: {
        peakBig, meanBig: counted ? bigSum / counted : 0,
        budgetHits: stage.stats().effects.hits - hitsBefore,
        nearAlphaMean: nearFrames ? nearSum / nearFrames : 0,
        created: stage.stats().effects.created,
      },
    };
    phase = 'done';
    panelNow = true; // show the verdict on this very frame
    window.stressResult = verdict;
  }

  function crowdCount(): number {
    return state.enemies.enemies.filter(e => !isAttachment(e) && e.boss !== true && e.elite === undefined).length;
  }

  function eliteCount(): number {
    return state.enemies.enemies.filter(e => e.elite !== undefined).length;
  }

  function summary(): Record<string, number> {
    const batch = stage.stats().batch;
    return {
      normals: crowdCount(), elites: eliteCount(), foeShots: state.enemyShots.length,
      shots: state.bullets.length,
      xp: state.pickups.filter(p => p.kind === 'xp').length, pickups: state.pickups.length,
      warnings: state.boss.warnings.length, summons: state.summons.length,
      hostileSummons: state.summons.filter(s => s.fromCut === true).length,
      numbers: stage.stats().numbers,
      crowd: batch.crowd, loot: batch.loot, shotParticles: batch.foeShots, flash: batch.flash,
      overflow: batch.overflow, leaks: batch.leaks,
    };
  }

  function save(result: Result): void {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' }));
    link.download = 'stress-result.json';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  install({
    get scene() { return phase; },
    get state() {
      return {
        steps, hero: { ...state.player }, kills: state.kills, onField: summary(),
        time: state.clock.elapsed, gold: state.gold,
        damage: { effective: Array.from(state.damageRecord.effective), overkill: Array.from(state.damageRecord.overkill), hits: Array.from(state.damageRecord.hits) },
        gpu: stage.gpu(), batch: stage.stats().batch,
      };
    },
    press: keys.press,
    hold: keys.hold,
    stats: () => stage.stats(),
    inject(kind, x, y, value) { injected.push([kind, x, y, value]); },
    step(n = 1, draw = true) {
      for (let i = 0; i < n; i++) {
        if (draw) frame(STEP, () => { step(); return 1; });
        else { step(); state.events.clear(); }
      }
    },
  });

  if (params.get('run') === '1') begin();
  stage.show('play', state);
  stage.render();
  frame(0, () => 1);
  if (manual) return;

  const due = makePacer(settings.frame.per_second);
  let last: number | undefined;
  requestAnimationFrame(function loop(now) {
    requestAnimationFrame(loop);
    if (!due(now)) return;
    const gap = last === undefined ? STEP : (now - last) / 1000;
    last = now;
    const measuring = phase === 'measuring';
    frame(gap, () => advance(Math.abs(gap - STEP) < SNAP_SECONDS ? STEP : gap));
    // The frame that started a run is not part of it.
    if (measuring) record(gap);
    report(gap);
  });
}
