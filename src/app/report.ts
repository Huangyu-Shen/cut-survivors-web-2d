// The battle report: the one model the settlement page and the clipboard share,
// so the visible page and the copied text cannot drift (plan U9/KTD10). Pure
// functions over the run; no DOM here, which keeps the text easy to test.
import { SETTLEMENT_TUNING, type UiText } from '../content';
import { bossDef, damageBreakdown, type Run } from '../game';
import { SCHOOL } from './offers';
import type { PerfSummary } from './perf';

const NUMBER = new Intl.NumberFormat('en-US');

/** How the run ended: the hero won, fell, or the player finished it on purpose. */
export type ReportOutcome = 'victory' | 'defeat' | 'ended' | 'unfinished';

/** One floor's telemetry, ready to print. */
export interface ReportLayer {
  name: string;
  /** Seconds from entering to the boss appearing; null when he never did. */
  summonSeconds: number | null;
  /** Seconds of boss fight so far (or until his fall); null without a boss. */
  bossSeconds: number | null;
  frenzied: boolean;
  cleared: boolean;
}

export interface ReportCard { name: string; level: number }
export interface ReportCut { name: string; school: string; /** The affix taken from it, when one was pasted. */ took?: string }

/** The performance paragraph: the monitor's record plus the screen it ran on. */
export interface ReportPerf extends PerfSummary {
  /** The graphics card and driver the battle was drawn with. */
  gpu: string;
  canvas: { width: number; height: number };
}

/** Everything R8 asks the settlement page and the copied text to show. */
export interface Report {
  outcome: ReportOutcome;
  build: string;
  seed: number;
  stance: string;
  mainSchool: string;
  subSchool: string;
  level: number;
  levelUps: number;
  kills: number;
  /** Seconds survived. */
  survived: number;
  layers: ReportLayer[];
  totalEffective: number;
  damageTaken: number;
  /** Only for a defeat; null otherwise. */
  deathSource: string | null;
  /** Held cards with their current (one-based) level. */
  cards: ReportCard[];
  /** Every cut, in cut order. */
  cuts: ReportCut[];
  /** The names of the BOSS moves the BOSS learned from the affixes taken, in order. */
  bossLearned: string[];
  /** Gold left at the end of the run, before it is turned into score (KTD4). */
  gold: number;
  /** The carried gold turned into points by `settlement.score_per_gold`. */
  score: number;
  /** The performance paragraph; null when the monitor was never on this run. */
  perf: ReportPerf | null;
}

/** "03:12" for a duration in seconds. */
export function mmss(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(whole / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}`;
}

/** The school's display word, falling back to its raw key. */
function schoolName(school: string): string {
  return SCHOOL[school] ?? school;
}

/** A card's display name, looked up from what the run still carries. */
function cardName(run: Run, cardId: string): string {
  const held = new Map(run.cardStates.map(state => [state.card.id, state.card.name]));
  const book = new Map(run.boss.cards.map(card => [card.id, card.name]));
  return held.get(cardId) ?? book.get(cardId) ?? cardId;
}

/** The hit that ended the run, as a readable sentence (plan U9/KTD10). */
function deathSourceText(run: Run, labels: UiText): string | null {
  const hit = run.telemetry.lastHitSource;
  if (!hit) return null;
  const base = labels.deaths[hit.kind] ?? hit.kind;
  if (hit.kind.startsWith('boss_')) {
    // Elite cut actions share the boss hit kinds during the field phase; they are
    // never the floor boss, so they get the elite wording (review B2).
    if (hit.phase === 'field' || hit.sourceId?.startsWith('elite:')) {
      return labels.deaths.elite_move ?? 'elite move';
    }
    const def = bossDef(run);
    if (!def) return base;
    // Own moves record their id, either bare or inside a cast id (`cast:<move>:<n>`).
    const id = hit.sourceId?.startsWith('cast:') ? hit.sourceId.split(':')[1] : hit.sourceId;
    const move = [...def.moves, ...def.critical.entry, ...def.critical.moves].find(item => item.id === id);
    return `${base}（${def.name}${move ? `·${move.name}` : ''}）`;
  }
  if (hit.sourceId) {
    const enemy = run.enemyDefs.find(def => def.id === hit.sourceId);
    if (enemy) return `${base}（${enemy.name}）`;
  }
  return base;
}

/** Builds the report model; the screen and the clipboard both read this. */
export function buildReport(run: Run, build: string, labels: UiText, perf: ReportPerf | null = null): Report {
  const layers: ReportLayer[] = run.telemetry.layerStats.map(stat => ({
    name: run.layers[stat.layerIndex]?.name ?? `第 ${stat.layerIndex + 1} 层`,
    summonSeconds: stat.bossSummonedAt === undefined ? null : stat.bossSummonedAt - stat.enteredAt,
    bossSeconds: stat.bossSummonedAt === undefined ? null : (stat.bossClearedAt ?? run.t) - stat.bossSummonedAt,
    frenzied: stat.frenzied === true,
    cleared: stat.bossClearedAt !== undefined,
  }));
  const sealed = new Set(run.cards.sealed);
  return {
    outcome: run.result === 'victory' ? 'victory' : run.result === 'defeat' ? 'defeat' : 'ended',
    build,
    seed: run.seed,
    stance: run.character.name,
    mainSchool: schoolName(run.character.school),
    subSchool: run.subSchool === null ? '——' : schoolName(run.subSchool),
    level: run.level,
    levelUps: run.telemetry.levelUps,
    kills: run.kills,
    survived: run.t,
    layers,
    totalEffective: damageBreakdown(run).total,
    damageTaken: run.telemetry.damageTaken,
    deathSource: run.result === 'defeat' ? deathSourceText(run, labels) : null,
    cards: run.cardStates
      .filter(state => !sealed.has(state.card.id))
      .map(state => ({ name: state.card.name, level: state.level + 1 })),
    cuts: run.telemetry.cutsHistory.map(cut => ({
      name: cardName(run, cut.cardId), school: schoolName(cut.school),
      took: cut.affixId === undefined ? undefined : run.affixTable.find(a => a.id === cut.affixId)?.name,
    })),
    bossLearned: run.taken.map(t => run.affixTable.find(a => a.id === t.affixId)?.move ?? t.affixId),
    gold: run.gold,
    score: Math.round(run.gold * SETTLEMENT_TUNING.scorePerGold),
    perf,
  };
}

/** One decimal place, the way frame rates are read. */
function one(value: number): string {
  return value.toFixed(1);
}

/** The performance paragraph the copied report grows once the monitor was on (R11, R12). */
function perfLines(report: Report, perf: ReportPerf): string[] {
  const start = perf.startedAt > 0 ? `从 ${mmss(perf.startedAt)} 起记录` : '开局起记录';
  const minutes = perf.minutes.length === 0
    ? ['· 没有完整的一分钟']
    : perf.minutes.map(minute => {
      // A minute shorter than one full second has no lowest window to report;
      // printing 0 would read as a dead minute.
      const lowest = minute.lowestFps > 0 ? `${one(minute.lowestFps)} 帧` : '—（不足 1 秒）';
      return `· 第 ${minute.minute + 1} 分钟：平均 ${one(minute.fps)} 帧，最低 ${lowest}`
        + `，怪物 ${NUMBER.format(minute.enemies)}，${minute.layer}，首领 ${minute.boss ? '是' : '否'}`;
    });
  return [
    '性能（游戏内监测）：',
    `· 记录时长：${mmss(perf.recordedSeconds)}（${start}）`,
    `· 平均帧数：${one(perf.averageFps)}`,
    `· 最差时段：${one(perf.worstFps)} 帧`,
    `· 明显卡顿（超过 ${Math.round(perf.hitchMs)} 毫秒）：${perf.hitches} 次`,
    `· 最长一次停顿：${one(perf.longestGapMs)} 毫秒`,
    '· 逐分钟：',
    ...minutes,
    `· 环境：版本 ${report.build}，画面 ${perf.canvas.width}×${perf.canvas.height}，`
      + `显卡 ${perf.gpu}，估计刷新率 ${perf.estimatedHz} 赫兹`,
  ];
}

/** The copied battle report: plain Chinese text, one field per line, no JSON (R8). */
export function reportText(report: Report): string {
  const result = { victory: '胜利', defeat: '败北', ended: '主动结束', unfinished: '未完成' }[report.outcome];
  const layers = report.layers.length === 0
    ? ['· 没有进入任何一层']
    : report.layers.map(layer => {
      const summon = layer.summonSeconds === null ? '未召唤' : mmss(layer.summonSeconds);
      const boss = layer.bossSeconds === null ? '未开始' : mmss(layer.bossSeconds);
      return `· ${layer.name} · 召唤 ${summon} · BOSS 战 ${boss} · 狂暴 ${layer.frenzied ? '是' : '否'}${layer.cleared ? ' · 已通过' : ''}`;
    });
  const cards = report.cards.length === 0
    ? '暂无'
    : report.cards.map(card => `${card.name} Lv${card.level}`).join('、');
  const cuts = report.cuts.length === 0
    ? '暂无'
    : report.cuts.map(cut => `${cut.name}（${cut.school}${cut.took ? `，取走「${cut.took}」` : '，没有贴'}）`).join('、');
  const learned = report.bossLearned.length === 0 ? '暂无' : report.bossLearned.join('、');
  const lines = [
    '剪纸幸存者 · 战报',
    `结果：${result}`,
    `版本：${report.build}`,
    `种子：${report.seed}`,
    `姿态：${report.stance}`,
    `主 / 副流派：${report.mainSchool} / ${report.subSchool}`,
    `等级：${report.level}（升级 ${report.levelUps} 次）`,
    `总击杀：${NUMBER.format(report.kills)}`,
    `生存时长：${mmss(report.survived)}`,
    '逐层：',
    ...layers,
    `总有效伤害：${NUMBER.format(Math.round(report.totalEffective))}`,
    `总承伤：${NUMBER.format(Math.round(report.damageTaken))}`,
  ];
  // 结余与分数同一行：分数绝不脱离它的换算出处单独出现（KTD4）。
  if (report.gold > 0) {
    const conversion = SETTLEMENT_TUNING.scorePerGold > 0
      ? `，折合 ${NUMBER.format(report.score)} 分（1 金 = ${SETTLEMENT_TUNING.scorePerGold} 分）`
      : '';
    lines.push(`结余金币：${NUMBER.format(report.gold)} 金${conversion}`);
  }
  if (report.deathSource) lines.push(`死亡来源：${report.deathSource}`);
  lines.push(`持卡：${cards}`, `已剪卡：${cuts}`, `首领学会的招式：${learned}`);
  if (report.perf) lines.push(...perfLines(report, report.perf));
  return lines.join('\n');
}
