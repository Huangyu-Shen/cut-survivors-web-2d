// Plan 0.1.6 U1/U2: the record only reads the run, keeps points and events with
// their game time, and the data file carries the same totals as the report.
import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, DIFFICULTY, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING, ENEMIES, LAYERS, LOOT,
  PICKUP_TUNING, RUN_LOG, UI_TEXT, XP_CURVE, allCards,
} from '../../../src/content';
import { createRun, damageBreakdown, stepRun, type Run } from '../../../src/game';
import { chartTabs, damageViews } from '../../../src/app/chart-view';
import { createRecorder } from '../../../src/app/recorder';
import { buildReport } from '../../../src/app/report';
import { runFileText } from '../../../src/app/run-file';

const STEP = 1 / 60;
const words = { source: (key: string) => key, kind: (kind: string) => UI_TEXT.deaths[kind] ?? kind };
const noPerf = () => null;

function arena(): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 7, xpCurve: XP_CURVE, cards: allCards(), enemies: ENEMIES,
    bossDefs: BOSSES, bossScaling: BOSS_SCALING, difficulty: DIFFICULTY, bullets: BULLETS, combat: COMBAT_TUNING, loot: LOOT,
    pickupTuning: PICKUP_TUNING, cutMoves: CUT_MOVES, cutTuning: CUT_TUNING,
  });
  run.player.maxHp = run.player.hp = 1e6;
  return run;
}

/** Walks right for `seconds`, recording when asked to. */
function play(seconds: number, record: boolean) {
  const run = arena();
  let wall = 0;
  const recorder = createRecorder(RUN_LOG, () => wall);
  if (record) recorder.observe(run, 0, noPerf);
  for (let i = 0; i < seconds / STEP; i++) {
    stepRun(run, { x: 1, y: 0 }, STEP);
    wall += STEP;
    if (record) recorder.observe(run, STEP, noPerf);
  }
  if (record) recorder.close(run, noPerf);
  return { run, recorder };
}

describe('run recorder (0.1.6)', () => {
  it('Covers AE3. recording never changes how the run plays', () => {
    const a = play(60, true).run, b = play(60, false).run;
    expect([a.kills, a.level, a.player.hp, a.enemies.enemies.length, a.rng()])
      .toEqual([b.kills, b.level, b.player.hp, b.enemies.enemies.length, b.rng()]);
  });

  it('takes one point per interval and ends where the run did', () => {
    const { run, recorder } = play(23, true);
    const times = recorder.record.points.map(p => Math.round(p.t));
    expect(times).toEqual([0, 5, 10, 15, 20, 23]);
    expect(recorder.record.points.at(-1)).toMatchObject({ kills: run.kills, level: run.level });
  });

  it('marks cuts, level-ups and the cells walked through with the game time', () => {
    const run = arena();
    const recorder = createRecorder(RUN_LOG, () => 0);
    recorder.observe(run, 0, noPerf);
    stepRun(run, { x: 1, y: 0 }, STEP);
    run.level += 1;
    run.telemetry.cutsHistory.push({ cardId: 'w_volley', school: 'barrage', layerIndex: 0, levelAtCut: 0, owned: false });
    run.telemetry.damageTaken += 9;
    recorder.observe(run, STEP, noPerf);
    expect(recorder.record.events.map(e => e.type)).toEqual(expect.arrayContaining(['升级', '剪卡']));
    expect(recorder.record.events.every(e => e.t === run.t)).toBe(true);
    expect(Object.values(recorder.record.dwell)).toEqual([STEP]);
    expect(Object.values(recorder.record.hits)).toEqual([9]);
  });

  it('Covers AE2. the file carries the report totals and every table', () => {
    const { run, recorder } = play(90, true);
    const report = buildReport(run, 'test', UI_TEXT);
    const text = runFileText(report, recorder.record, {
      id: 'abc', startedAt: '2026/12/11 12:00:00', finished: false, browser: 'node', intervalSeconds: 5, heatCell: 80,
    }, words.source, words.kind);
    const dealt = recorder.record.points.at(-1)!.dealt;
    expect(Object.values(dealt).reduce((a, b) => a + b, 0)).toBeCloseTo(damageBreakdown(run).total);
    expect(text).toContain(`总击杀：${report.kills}`);
    expect(text).toContain('状态：未完成');
    for (const head of ['[事件]', '[时间点]', '[各来源累计伤害]', '[各类累计承伤]', '[停留秒数热力]', '[受击扣血热力]']) expect(text).toContain(head);
    const rows = text.split('[时间点]\n')[1]!.split('\n\n')[0]!.split('\n');
    expect(rows).toHaveLength(recorder.record.points.length + 1);
    expect(new Set(rows.map(row => row.split(',').length))).toEqual(new Set([16]));
  });

  it('Covers AE5. draws data for an empty run and folds many sources into 其他', () => {
    const run = arena();
    const recorder = createRecorder(RUN_LOG, () => 0);
    recorder.observe(run, 0, noPerf);
    const report = buildReport(run, 'test', UI_TEXT);
    expect(chartTabs(recorder.record, report, words, RUN_LOG).length).toBeGreaterThan(5);
    recorder.record.points[0]!.dealt = Object.fromEntries(Array.from({ length: 15 }, (_, i) => [`s${i}`, 100 - i]));
    const pie = damageViews(recorder.record, words, RUN_LOG)[0]!.charts[0]!;
    expect(pie.kind === 'donut' && pie.slices.map(s => s.name)).toEqual(['s0', 's1', 's2', 's3', 's4', '其他']);
  });
});
