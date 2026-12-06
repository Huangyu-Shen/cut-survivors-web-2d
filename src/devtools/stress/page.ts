// The stress page: the fixed horde battle, a panel with frame rate and the time
// each part takes, and a measured run that ends in a result.
//
//   ?run=1       measure as soon as the page is up
//   ?expect=x    the graphics card the run is meant to measure (a word of its name)
//   ?manual=1    the loop does not run; only window.game.step() moves the battle
//
// Arrows move the hero outside a measured run; Enter starts one; S saves its result.

import settings from '../../../data/devtools_stress.json';
import { readHordeTuning } from '../../content';
import { STEP, makeFixedStep, makeRng } from '../../core';
import { createHorde, stepHorde, type Horde, type HordeCounts, type HordeMove, type HordePart } from '../../game';
import { install, manual, params, seedFrom } from '../../hook';
import { createKeyboard } from '../../platform';
import { createHordeStage } from '../../render';
import { judge, type Rules, type Verdict } from './judge';
import { makePacer } from './pace';

const PARTS = ['move', 'attack', 'loot', 'draw', 'render'] as const;
type Part = (typeof PARTS)[number];
const NAMES: Record<Part, string> = { move: '移动与挤开', attack: '攻击与子弹', loot: '掉落与补怪', draw: '画面更新', render: '提交绘制' };
const PANEL_SECONDS = 0.5;
/** A frame this close to one step long runs exactly one step, so refresh wobble never gives 0 then 2. */
const SNAP_SECONDS = 0.002;

/** A measured run's result, also on window.stressResult. */
export interface Result extends Verdict {
  gpu: string;
  canvas: { width: number; height: number };
  /** Milliseconds each part took in a measured frame: average and the slowest 1% line. */
  parts: Record<string, { average: number; p99: number }>;
  onField: Record<string, number>;
  kills: number;
  rules: Rules;
}

declare global {
  interface Window { stressResult?: Result }
}

const COUNTS: HordeCounts = {
  normals: settings.counts.normals, elites: settings.counts.elites, shots: settings.counts.shots,
  foeShots: settings.counts.foe_shots, xp: settings.counts.xp, warnings: settings.counts.warnings,
};
const RULES: Rules = {
  warmupSeconds: settings.measure.warmup_seconds, seconds: settings.measure.seconds,
  minFps: settings.pass.min_fps, slowMs: settings.pass.slow_ms, slowShare: settings.pass.slow_share,
  hitchMs: settings.pass.hitch_ms, hitches: settings.pass.hitches, longestMs: settings.pass.longest_ms,
};
/** The measured route: a square, one leg each way. */
const LEGS: readonly HordeMove[] = [{ dx: 1, dy: 0 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }, { dx: 0, dy: -1 }];
const LEG_STEPS = Math.round(settings.route.leg_seconds / STEP);
// Room for every frame of a run, so measuring allocates nothing.
const ROOM = Math.ceil((RULES.warmupSeconds + RULES.seconds + 5) * settings.frame.per_second);

export async function startStress(): Promise<void> {
  document.documentElement.dataset.page = 'cut-survivor-stress';
  const tuning = readHordeTuning();
  const fresh = (): Horde => createHorde(tuning, COUNTS, makeRng(seedFrom(settings.seed)));
  let horde = fresh();
  const keys = createKeyboard(() => {});
  const canvas = document.querySelector<HTMLCanvasElement>('#stage')!;
  const panel = document.querySelector<HTMLElement>('#panel')!;
  const stage = await createHordeStage(canvas, horde, settings.effects);

  let phase: 'free' | 'measuring' | 'done' = 'free';
  let steps = 0;
  const gaps = new Float64Array(ROOM);
  const times = Object.fromEntries(PARTS.map(p => [p, new Float64Array(ROOM)])) as Record<Part, Float64Array>;
  let frames = 0, elapsed = 0;
  const spent = Object.fromEntries(PARTS.map(p => [p, 0])) as Record<Part, number>; // this frame
  let verdict: Result | undefined;
  // The panel's running averages.
  let panelSeconds = 0, panelFrames = 0, panelLongest = 0, panelNow = false;
  const panelSpent = Object.fromEntries(PARTS.map(p => [p, 0])) as Record<Part, number>;

  function begin(): void {
    horde = fresh();
    phase = 'measuring'; steps = 0; frames = 0; elapsed = 0; verdict = undefined; window.stressResult = undefined;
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
    const move: HordeMove = phase === 'measuring'
      ? LEGS[Math.floor(steps / LEG_STEPS) % LEGS.length]!
      : { dx: (keys.held('ArrowRight') ? 1 : 0) - (keys.held('ArrowLeft') ? 1 : 0), dy: (keys.held('ArrowDown') ? 1 : 0) - (keys.held('ArrowUp') ? 1 : 0) };
    mark = performance.now();
    stepHorde(horde, move, STEP, passed as (part: HordePart) => void);
    steps++;
    keys.endStep();
  }

  const advance = makeFixedStep(step);
  function frame(seconds: number, run: () => void): void {
    for (const p of PARTS) spent[p] = 0;
    run();
    mark = performance.now();
    stage.draw(horde, seconds);
    horde.events.clear();
    passed('draw');
    stage.render();
    passed('render');
  }

  function report(seconds: number): void {
    panelSeconds += seconds; panelFrames++; panelLongest = Math.max(panelLongest, seconds);
    for (const p of PARTS) panelSpent[p] += spent[p];
    if (panelSeconds < PANEL_SECONDS && !panelNow) return;
    panelNow = false;
    const lines = [
      `帧数 ${(panelFrames / panelSeconds).toFixed(1)}   最长间隔 ${(panelLongest * 1000).toFixed(1)} 毫秒`,
      ...PARTS.map(p => `${NAMES[p]}  ${(panelSpent[p] / panelFrames).toFixed(2)} 毫秒`),
      `小怪 ${COUNTS.normals}  敌弹 ${horde.foeShots.pool.count}  经验 ${horde.xp.pool.count}  纸屑 ${stage.showing().scraps}`,
      `画面 ${stage.size().width}×${stage.size().height}`,
      stage.gpu,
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
    if (elapsed >= RULES.warmupSeconds + RULES.seconds || frames === ROOM) finish();
  }

  function finish(): void {
    const k = Math.min(screen.width / tuning.field.width, screen.height / tuning.field.height) * devicePixelRatio;
    const size = stage.size();
    const judged = judge(gaps.subarray(0, frames), RULES, {
      expect: params.get('expect') ?? '', gpu: stage.gpu, canvas: size,
      screen: { width: Math.round(tuning.field.width * k), height: Math.round(tuning.field.height * k) },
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
      ...judged, gpu: stage.gpu, canvas: size, parts, rules: RULES, kills: horde.kills,
      onField: { ...summary() },
    };
    phase = 'done';
    panelNow = true; // show the verdict on this very frame
    window.stressResult = verdict;
  }

  function summary(): Record<string, number> {
    return {
      normals: horde.enemies.pool.count - COUNTS.elites, elites: COUNTS.elites,
      shots: horde.shots.pool.count, foeShots: horde.foeShots.pool.count, xp: horde.xp.pool.count,
      warnings: COUNTS.warnings, ...stage.showing(),
    };
  }

  function save(result: Result): void {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' }));
    link.download = 'horde-stress-result.json';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  install({
    get scene() { return phase; },
    get state() { return { steps, hero: { ...horde.hero }, kills: horde.kills, onField: summary(), gpu: stage.gpu }; },
    press: keys.press,
    hold: keys.hold,
    step(n = 1, draw = true) {
      for (let i = 0; i < n; i++) {
        if (draw) frame(STEP, step);
        else { step(); horde.events.clear(); }
      }
    },
  });

  if (params.get('run') === '1') begin();
  frame(0, () => {});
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
