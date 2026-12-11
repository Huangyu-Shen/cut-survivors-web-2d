// The data file a friend sends back (plan 0.1.6 U2/KTD4): the readable battle
// report first, then the whole record as small comma-separated tables. Plain
// text, so it opens anywhere and needs no tool to read.
import { reportText, type Report } from './report';
import type { HeatCells, RunRecord } from './recorder';

export const RUN_FILE_FORMAT = 1;

export interface RunFileMeta {
  /** Unique to one run, so two files of the same seed can be told apart. */
  id: string;
  /** When the run began, in the player's local time. */
  startedAt: string;
  /** False while the run was still going when this was written. */
  finished: boolean;
  /** The browser's own description of itself. */
  browser: string;
  intervalSeconds: number;
  /** Side of one heat cell in world units. */
  heatCell: number;
}

/** One decimal at most, so the tables stay short. */
function short(value: number): string {
  return String(Math.round(value * 10) / 10);
}

/** A comma, quote or newline would break a row; card names are the only free text. */
function cell(text: string): string {
  return text.replace(/[,\r\n]+/g, '、');
}

/** One visited cell per row. */
function heat(cells: HeatCells): string[] {
  return ['列,行,值', ...Object.entries(cells).map(([key, value]) => `${key.replace(':', ',')},${short(value)}`)];
}

/** One column per key that ever appeared, one row per point. */
function byKey(record: RunRecord, field: 'dealt' | 'taken', name: (key: string) => string): string[] {
  const keys = [...new Set(record.points.flatMap(point => Object.keys(point[field])))];
  return [
    ['t', ...keys.map(key => cell(name(key)))].join(','),
    ...record.points.map(point => [short(point.t), ...keys.map(key => short(point[field][key] ?? 0))].join(',')),
  ];
}

/** The whole file's text. `sourceName` and `kindName` turn record keys into words. */
export function runFileText(
  report: Report, record: RunRecord, meta: RunFileMeta,
  sourceName: (key: string) => string, kindName: (kind: string) => string,
): string {
  const taken = record.points[record.points.length - 1]?.taken ?? {};
  const sources = Object.entries(taken).sort((a, b) => b[1] - a[1])
    .map(([kind, hp]) => `${kindName(kind)} ${Math.round(hp)}`).join('、');
  return [
    reportText(report),
    `承伤来源：${sources || '没有受伤'}`,
    '',
    '===== 以下是完整数据 =====',
    `格式：${RUN_FILE_FORMAT}`,
    `编号：${meta.id}`,
    `开局时间：${meta.startedAt}`,
    `状态：${meta.finished ? '已结束' : '未完成'}`,
    `浏览器：${meta.browser}`,
    `时间点间隔：${meta.intervalSeconds} 秒（游戏时间）`,
    `热力格边长：${meta.heatCell}（世界坐标，地图没有边界）`,
    '',
    '[事件]',
    '游戏秒,现实秒,类型,内容',
    ...record.events.map(e => `${short(e.t)},${short(e.wall)},${e.type},${cell(e.detail)}`),
    '',
    '[时间点]',
    't,血量,护盾,等级,金币,累计收入,累计支出,击杀,怪物,层,打首领,首领血量,帧数,最低帧,最长停顿毫秒,卡顿次数',
    ...record.points.map(p => [
      p.t, p.hp, p.shield, p.level, p.gold, p.earned, p.spent, p.kills, p.enemies, p.floor, p.boss ? 1 : 0, p.bossHp,
    ].map(short).concat(p.perf ? [p.perf.fps, p.perf.lowestFps, p.perf.longestMs, p.perf.hitches].map(short) : ['', '', '', '']).join(',')),
    '',
    '[各来源累计伤害]',
    ...byKey(record, 'dealt', sourceName),
    '',
    '[各类累计承伤]',
    ...byKey(record, 'taken', kindName),
    '',
    '[停留秒数热力]',
    ...heat(record.dwell),
    '',
    '[受击扣血热力]',
    ...heat(record.hits),
    '',
  ].join('\n');
}
