// Turns the run record into the charts' plain data (plan 0.1.6 U3, R10, R11).
// Colour follows the source, not the chart: a card keeps its colour on every page.
import type { RunLogLooks } from '../content';
import type { ChartSpec, ChartTab, Mark, Slice } from '../ui';
import type { HeatCells, RunPoint, RunRecord } from './recorder';
import type { Report } from './report';

export interface ChartWords {
  source(key: string): string;
  kind(kind: string): string;
}

const MARK_NAMES: Readonly<Record<string, string>> = { 首领出现: '首领', 首领倒下: '击破', 剪卡: '剪卡', 死亡: '死亡', 复活: '复活' };

/** The marks a time chart carries, from the events worth seeing. */
function marksOf(record: RunRecord): Mark[] {
  return record.events.flatMap(event => (MARK_NAMES[event.type] ? [{ t: event.t, label: MARK_NAMES[event.type]! }] : []));
}

/** The largest few of a total, each with its colour, and the rest as 其他. */
function ranked(totals: Record<string, number>, name: (key: string) => string, looks: RunLogLooks): { keys: string[]; slices: Slice[] } {
  const sorted = Object.entries(totals).filter(([, value]) => value > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const top = sorted.slice(0, looks.pie_top);
  const slices = top.map(([key, value], i) => ({ name: name(key), value, color: looks.series_colors[i]! }));
  const rest = sorted.slice(looks.pie_top).reduce((sum, [, value]) => sum + value, 0);
  if (rest > 0) slices.push({ name: '其他', value: rest, color: looks.other_color });
  return { keys: top.map(([key]) => key), slices };
}

const last = (points: readonly RunPoint[]): RunPoint | undefined => points[points.length - 1];

/** The damage page's two extra views. */
export function damageViews(record: RunRecord, words: ChartWords, looks: RunLogLooks): ChartTab[] {
  const points = record.points;
  const { keys, slices } = ranked(last(points)?.dealt ?? {}, words.source, looks);
  const x = points.map(p => p.t);
  const series = keys.map((key, i) => ({ name: words.source(key), color: slices[i]!.color, values: points.map(p => p.dealt[key] ?? 0) }));
  const others = points.map(p => Object.entries(p.dealt).reduce((sum, [key, value]) => (keys.includes(key) ? sum : sum + value), 0));
  if (others.some(value => value > 0)) series.push({ name: '其他', color: looks.other_color, values: others });
  return [
    { name: '占比', layout: 'row', charts: [{ kind: 'donut', title: '伤害占比', slices }] },
    { name: '走势', layout: 'row', charts: [{ kind: 'lines', title: '各来源累计伤害', x, series, marks: marksOf(record) }] },
  ];
}

/** Gold in and out, minute by minute. */
function goldByMinute(points: readonly RunPoint[], marks: readonly Mark[], looks: RunLogLooks): ChartSpec {
  const minutes: { earned: number; spent: number }[] = [];
  let before = { earned: 0, spent: 0 };
  for (const p of points) {
    // A point on the minute closes the minute before it.
    const minute = Math.max(0, Math.ceil(p.t / 60) - 1);
    while (minutes.length <= minute) minutes.push({ earned: 0, spent: 0 });
    minutes[minute]!.earned += p.earned - before.earned;
    minutes[minute]!.spent += p.spent - before.spent;
    before = p;
  }
  return {
    kind: 'columns', title: '每分钟金币', marks, secondsPerColumn: 60, labels: minutes.map((_, i) => `${i + 1}分`),
    series: [
      { name: '收入', color: looks.series_colors[0]!, values: minutes.map(m => m.earned) },
      { name: '花费', color: looks.series_colors[1]!, values: minutes.map(m => m.spent) },
    ],
  };
}

/** A map of visited cells, shifted so the visited area (`frame`) fills the chart. */
function fieldMap(title: string, cells: HeatCells, frame: HeatCells, color: string): ChartSpec {
  const at = (key: string): [number, number] => key.split(':').map(Number) as [number, number];
  const all = Object.keys(frame).map(at);
  if (all.length === 0) return { kind: 'heat', title, color, cols: 1, rows: 1, cells: [] };
  const cols = all.map(c => c[0]), rows = all.map(c => c[1]);
  const left = Math.min(...cols), top = Math.min(...rows);
  return {
    kind: 'heat', title, color,
    cols: Math.max(...cols) - left + 1, rows: Math.max(...rows) - top + 1,
    cells: Object.entries(cells).map(([key, value]) => { const [col, row] = at(key); return { col: col - left, row: row - top, value }; }),
  };
}

/** Time spent on each floor reached, whether or not its BOSS was called. */
function floorSeconds(points: readonly RunPoint[]): number[] {
  const seconds: number[] = [];
  let before = 0;
  for (const p of points) {
    seconds[p.floor - 1] = (seconds[p.floor - 1] ?? 0) + (p.t - before);
    before = p.t;
  }
  return seconds;
}

/** HP lost by kind in each slice of the run. */
function takenOverTime(points: readonly RunPoint[], marks: readonly Mark[], words: ChartWords, looks: RunLogLooks): ChartSpec {
  const buckets = looks.time_buckets, width = Math.max(1, (last(points)?.t ?? 0) / buckets);
  const kinds = Object.entries(last(points)?.taken ?? {}).sort((a, b) => b[1] - a[1]).map(([kind]) => kind);
  const sums = kinds.map(() => new Array<number>(buckets).fill(0));
  let before: Record<string, number> = {};
  for (const p of points) {
    const bucket = Math.min(buckets - 1, Math.max(0, Math.ceil(p.t / width) - 1));
    kinds.forEach((kind, row) => { sums[row]![bucket]! += (p.taken[kind] ?? 0) - (before[kind] ?? 0); });
    before = p.taken;
  }
  const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  return {
    kind: 'heat', title: '什么时候被什么打（扣血）', marks, secondsPerColumn: width, color: looks.series_colors[3]!, cols: buckets, rows: Math.max(1, kinds.length),
    rowLabels: kinds.map(words.kind), colLabels: Array.from({ length: buckets }, (_, i) => clock(i * width)),
    cells: sums.flatMap((row, r) => row.map((value, col) => ({ col, row: r, value }))).filter(c => c.value > 0),
  };
}

/** Rows the bar chart has room for; beyond them the smallest fold into 其他. */
const BAR_ROWS = 13;

function sourceRows(dealt: Record<string, number>, words: ChartWords, color: (key: string) => string, looks: RunLogLooks): Slice[] {
  const sorted = Object.entries(dealt).sort((a, b) => b[1] - a[1]);
  const shown = sorted.length > BAR_ROWS ? BAR_ROWS - 1 : sorted.length;
  const rows = sorted.slice(0, shown).map(([key, value]) => ({ name: words.source(key), value, color: color(key) }));
  const rest = sorted.slice(shown).reduce((sum, [, value]) => sum + value, 0);
  if (rest > 0) rows.push({ name: '其他', value: rest, color: looks.other_color });
  return rows;
}

/** Every page of the run's charts. */
export function chartTabs(record: RunRecord, report: Report, words: ChartWords, looks: RunLogLooks): ChartTab[] {
  const points = record.points, x = points.map(p => p.t), marks = marksOf(record);
  const [blue, orange, green, red] = looks.series_colors as [string, string, string, string];
  const dealt = last(points)?.dealt ?? {};
  const { keys } = ranked(dealt, words.source, looks);
  const color = (key: string): string => looks.series_colors[keys.indexOf(key)] ?? looks.other_color;
  const [share, trend] = damageViews(record, words, looks);
  const one = (title: string, name: string, values: number[], tint = blue): ChartSpec =>
    ({ kind: 'lines', title, x, series: [{ name, color: tint, values }], marks });
  const measured = points.filter(p => p.perf);
  return [
    {
      name: '伤害', layout: 'row', charts: [share!.charts[0]!, {
        kind: 'bars', title: '各来源总伤害',
        rows: sourceRows(dealt, words, color, looks),
      }],
    },
    { name: '走势', layout: 'row', charts: trend!.charts },
    {
      name: '生存', layout: 'row', charts: [
        one('血量', '血量', points.map(p => p.hp), red),
        { kind: 'donut', title: '承伤来源', slices: ranked(last(points)?.taken ?? {}, words.kind, looks).slices },
      ],
    },
    { name: '节奏', layout: 'column', charts: [one('等级', '等级', points.map(p => p.level)), one('累计击杀', '击杀', points.map(p => p.kills))] },
    {
      name: '经济', layout: 'row', charts: [goldByMinute(points, marks, looks), {
        kind: 'bars', title: '每层用时（秒）',
        rows: floorSeconds(points).map((value, i) => ({ name: (report.layers[i]?.name ?? `第 ${i + 1} 层`).split('·')[0]!.trim(), value, color: blue })),
      }],
    },
    {
      name: '走位', layout: 'row', charts: [
        fieldMap('停留（秒）', record.dwell, record.dwell, blue),
        fieldMap('受伤位置（扣血）', record.hits, record.dwell, red),
      ],
    },
    { name: '受伤时段', layout: 'row', charts: [takenOverTime(points, marks, words, looks)] },
    {
      name: '性能', layout: 'column', charts: [
        {
          kind: 'lines', title: '帧数', x: measured.map(p => p.t), marks,
          series: [
            { name: '平均', color: blue, values: measured.map(p => p.perf!.fps) },
            { name: '最低', color: orange, values: measured.map(p => p.perf!.lowestFps) },
          ],
        },
        one('场上怪物数', '怪物', points.map(p => p.enemies), green),
      ],
    },
  ];
}
