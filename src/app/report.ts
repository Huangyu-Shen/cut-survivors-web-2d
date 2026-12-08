// The battle report: the one model the settlement page and the clipboard share,
// so the visible page and the copied text cannot drift (plan U9/KTD10). Pure
// functions over the run; no DOM here, which keeps the text easy to test.
import type { UiText } from '../content';
import { bossDef, damageBreakdown, type Run } from '../game';
import { SCHOOL } from './offers';

const NUMBER = new Intl.NumberFormat('en-US');

/** How the run ended: the hero won, fell, or the player finished it on purpose. */
export type ReportOutcome = 'victory' | 'defeat' | 'ended';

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
export interface ReportCut { name: string; school: string }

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
    return def ? `${base}（${def.name}）` : base;
  }
  if (hit.sourceId) {
    const enemy = run.enemyDefs.find(def => def.id === hit.sourceId);
    if (enemy) return `${base}（${enemy.name}）`;
  }
  return base;
}

/** Builds the report model; the screen and the clipboard both read this. */
export function buildReport(run: Run, build: string, labels: UiText): Report {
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
    cuts: run.telemetry.cutsHistory.map(cut => ({ name: cardName(run, cut.cardId), school: schoolName(cut.school) })),
  };
}

/** The copied battle report: plain Chinese text, one field per line, no JSON (R8). */
export function reportText(report: Report): string {
  const result = report.outcome === 'victory' ? '胜利' : report.outcome === 'defeat' ? '败北' : '主动结束';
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
    : report.cuts.map(cut => `${cut.name}（${cut.school}）`).join('、');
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
  if (report.deathSource) lines.push(`死亡来源：${report.deathSource}`);
  lines.push(`持卡：${cards}`, `已剪卡：${cuts}`);
  return lines.join('\n');
}
