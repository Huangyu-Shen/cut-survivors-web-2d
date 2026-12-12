// The balance report (Area E plan U4): the sweep files write small parts, and
// this module assembles them into one JSON, one Chinese summary, and the G1-G8
// gate table. Assembly is pure, so a unit test can feed it synthetic parts.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fingerprintData } from '../../tools/balance-fingerprint.mjs';
import { MERCHANT, MERCHANT_PRICES, REFRESH_PRICES, allCards } from '../../src/content';
import { priceScaleAt, tierPrice } from '../../src/game/loot/merchant';
import { curveValue } from '../../src/game/loot/pickups';
import type { BotReport } from './bot';
import {
  GATE_BOUNDS, gateBosses, gateCards, gateCuts, gateDeterminism, gateEconomy, gateRunLength,
  gateStanceBalance, gateStationary, mean, percentile, type CardGateRow, type GateResult, type RunSummary,
} from './gates';
import type { CardAuditRow } from './probe';

export const EVIDENCE_DIR = 'production/qa/evidence/balance';
export const PART_DIR = `${EVIDENCE_DIR}/parts`;
export const REPORT_PATH = `${EVIDENCE_DIR}/report.json`;
export const SUMMARY_PATH = `${EVIDENCE_DIR}/summary.md`;
export const BASELINE_PATH = `${EVIDENCE_DIR}/baseline-pre-tune.json`;

/** 购买力观测的三个时点：开局、中段、第 25 分钟（KTD5）。 */
const POWER_TIMES = [0, 600, 1500] as const;

/** The parts the sweep tests leave behind for the report step. */
export interface BalanceParts {
  /** Standing still runs from both stances (G1). */
  stationary: BotReport[];
  /** The original-flavour end of the hidden adjustment, stance seeds (G2). */
  push: BotReport[];
  /** The adjustment held off, stance seeds, for the shape of each floor's pressure (observation). */
  base: BotReport[];
  /** Own-school runs over the matrix seeds (G4, G6). */
  stance: BotReport[];
  /** The same seeds with the scissors never used (G6). */
  noCut: BotReport[];
  /** Six main schools x stances x seeds (G2, G3, G5). */
  schools: BotReport[];
  /** Every card at every level (G7). */
  cards: CardAuditRow[];
}

/** What one stance achieved in the matrix. */
export interface StanceRow {
  stance: string;
  runs: number;
  wins: number;
  winRate: number;
}

/** One line per school sample, for eyeballing the spread. */
export interface SchoolRow {
  stance: string;
  school: string;
  seed: number;
  result: string;
  t: number;
  floor: number;
  level: number;
  kills: number;
  gold: number;
  cuts: number;
  buys: number;
}

/** Share of max HP lost per third of a floor's field time, averaged over runs. */
export interface PressureRow {
  floor: number;
  samples: number;
  front: number;
  middle: number;
  last: number;
  /** Tight at the start and loosest in the middle. */
  tightThenLoose: boolean;
}

/** One BOSS's observed fight length. */
export interface BossRow {
  boss: string;
  fights: number;
  median: number;
  p90: number;
  min: number;
}

/** The whole report, saved to report.json. */
export interface BalanceReport {
  schemaVersion: 2;
  generatedAt: string;
  fingerprint: string;
  gates: GateResult[];
  stances: StanceRow[];
  schools: SchoolRow[];
  bosses: BossRow[];
  /** Observation, not a gate: damage taken in the three thirds of each floor's field time, adjustment held off. */
  pressureShape: PressureRow[];
  economy: {
    arrivals: number;
    purchases: number;
    refreshes: number;
    heals: number;
    goldSpent: number;
    avgBuysPerVisit: number;
    /** Median third-floor income per minute. */
    lateGoldPerMinute: number;
    /** Share of all damage taken that came from ordinary enemies' shots. */
    rangedShare: number;
    maxGoldLeft: number;
    refreshPrices: readonly number[];
    /** Paid card removals across the matrix (KTD5). */
    deletes: number;
    /** Card price at the opening, mid-run and 25 minutes, in minutes of income (KTD5 observation, no gate). */
    powerMinutes: readonly number[];
    /** Gold left at the end over all gold earned (KTD5 observation, no gate). */
    leftoverShare: number;
    /** Cumulative income at the end of the first two visits, by percentile (KTD9). */
    visitIncome: { visit: number; samples: number; p10: number; median: number; p90: number }[];
  };
  cuts: { average: number; cutWinRate: number; neverCutWinRate: number };
  cards: CardAuditRow[];
  runs: BotReport[];
}

/** A part carries the data fingerprint it was produced from, so a later stage
 *  (M2 packaging) cannot ship evidence generated against older numbers. */
interface PartEnvelope<T> {
  fingerprint: string;
  data: T;
}

/** Writes one part, stamped with the current data fingerprint. */
export function writePart(name: string, data: unknown): void {
  mkdirSync(PART_DIR, { recursive: true });
  const envelope: PartEnvelope<unknown> = { fingerprint: fingerprintData(), data };
  writeFileSync(join(PART_DIR, `${name}.json`), `${JSON.stringify(envelope, null, 2)}\n`);
}

/** Reads one part's data, or null when its sweep has not run. */
export function readPart<T>(name: string): T | null {
  const envelope = readPartEnvelope<T>(name);
  return envelope?.data ?? null;
}

/** The fingerprint a part was written from, or null when the part is missing. */
export function readPartFingerprint(name: string): string | null {
  return readPartEnvelope<unknown>(name)?.fingerprint ?? null;
}

function readPartEnvelope<T>(name: string): PartEnvelope<T> | null {
  try {
    return JSON.parse(readFileSync(join(PART_DIR, `${name}.json`), 'utf8')) as PartEnvelope<T>;
  } catch {
    return null;
  }
}

/** Drops the own-school runs duplicated by both the stance and school slices. */
function uniqueRuns(runs: readonly BotReport[]): BotReport[] {
  const seen = new Map<string, BotReport>();
  for (const run of runs) {
    const key = `${run.stance}|${run.mainSchool}|${run.seed}`;
    if (!seen.has(key)) seen.set(key, run);
  }
  return [...seen.values()];
}

/** The all-in-one matrix view the gates read. */
function matrix(parts: BalanceParts): readonly RunSummary[] {
  return uniqueRuns([...parts.schools, ...parts.stance]);
}

/** Groups runs by stance. */
function stanceRows(runs: readonly RunSummary[]): StanceRow[] {
  const stances = [...new Set(runs.map(r => r.stance))];
  return stances.map(stance => {
    const own = runs.filter(r => r.stance === stance);
    const wins = own.filter(r => r.result === 'victory').length;
    return { stance, runs: own.length, wins, winRate: own.length > 0 ? wins / own.length : 0 };
  });
}

/** Every cleared fight, grouped by BOSS. */
function bossRows(runs: readonly RunSummary[]): BossRow[] {  const cleared = runs.flatMap(r => r.bossFights.filter(f => f.cleared && f.boss !== null));
  const byBoss = new Map<string, number[]>();
  for (const fight of cleared) {
    const list = byBoss.get(fight.boss!) ?? [];
    list.push(fight.seconds);
    byBoss.set(fight.boss!, list);
  }
  return [...byBoss].map(([boss, seconds]) => ({
    boss, fights: seconds.length,
    median: percentile(seconds, 0.5), p90: percentile(seconds, 0.9), min: Math.min(...seconds),
  }));
}

/** How many cards a run holds, for the school table. */
function buysOf(run: BotReport): number {
  return run.merchant.purchases;
}

/**
 * Assembles a report from the parts. `determinism` is a pair of runs played
 * twice from the same seed; G8 compares them field by field.
 *
 * @example
 * const report = buildReport(parts, fingerprint, new Date().toISOString(), determinism);
 */
export function buildReport(
  parts: BalanceParts,
  fingerprint: string,
  generatedAt: string,
  determinism: { first: unknown; second: unknown },
): BalanceReport {
  const runs = matrix(parts);
  const rows = stanceRows(runs);
  const economy = {
    arrivals: runs.reduce((sum, r) => sum + r.merchant.arrivals, 0),
    purchases: runs.reduce((sum, r) => sum + r.merchant.purchases, 0),
    refreshes: runs.reduce((sum, r) => sum + r.merchant.refreshes, 0),
    heals: runs.reduce((sum, r) => sum + r.merchant.heals, 0),
    goldSpent: runs.reduce((sum, r) => sum + r.merchant.goldSpent, 0),
    avgBuysPerVisit: 0,
    lateGoldPerMinute: 0,
    rangedShare: 0,
    maxGoldLeft: Math.max(0, ...runs.flatMap(r => [...r.goldAtLayerEnd, r.gold])),
    refreshPrices: REFRESH_PRICES,
    deletes: runs.reduce((sum, r) => sum + (r.merchant.deletes ?? 0), 0),
    powerMinutes: [] as number[],
    leftoverShare: 0,
    visitIncome: [] as { visit: number; samples: number; p10: number; median: number; p90: number }[],
  };
  // 购买力与结余观测（KTD5）：只给下轮试玩对表，不参与门禁。
  economy.powerMinutes = POWER_TIMES.map(t => {
    const price = tierPrice(
      MERCHANT_PRICES.cardBasePriceNew * priceScaleAt(t, MERCHANT_PRICES),
      MERCHANT_PRICES.premiumCapCount, MERCHANT_PRICES.purchasePremium, MERCHANT_PRICES.premiumCapCount,
    );
    const income = curveValue(MERCHANT_PRICES.incomeReference, t);
    return income > 0 ? price / income : 0;
  });
  const earnedTotal = runs.reduce((sum, r) => sum + (r.earned ?? 0), 0);
  economy.leftoverShare = earnedTotal > 0 ? runs.reduce((sum, r) => sum + r.gold, 0) / earnedTotal : 0;
  economy.avgBuysPerVisit = economy.arrivals > 0 ? economy.purchases / economy.arrivals : Infinity;
  const bots = parts.schools;
  const rates = bots.flatMap(r => (r.lateGoldPerMinute === null ? [] : [r.lateGoldPerMinute])).sort((a, b) => a - b);
  economy.lateGoldPerMinute = rates[Math.floor(rates.length / 2)] ?? 0;
  const taken = bots.reduce((sum, r) => sum + r.damageTaken, 0);
  const shots = bots.reduce((sum, r) => sum + (r.damageByKind.enemy_shot ?? 0), 0);
  economy.rangedShare = taken > 0 ? shots / taken : 0;
  economy.visitIncome = [0, 1].map(visit => {
    const incomes = runs.flatMap(r => {
      const income = r.merchant.visitIncome?.[visit];
      return income === undefined ? [] : [income];
    });
    return {
      visit: visit + 1, samples: incomes.length,
      p10: percentile(incomes, 0.1), median: percentile(incomes, 0.5), p90: percentile(incomes, 0.9),
    };
  });
  const cutRate = runs.filter(r => r.cuts > 0);
  const cutWinRate = cutRate.length > 0 ? cutRate.filter(r => r.result === 'victory').length / cutRate.length : NaN;
  const neverWinRate = parts.noCut.length > 0
    ? parts.noCut.filter(r => r.result === 'victory').length / parts.noCut.length
    : NaN;
  const gateRows: CardGateRow[] = parts.cards;
  const gates: GateResult[] = [
    gateStationary(parts.stationary),
    gateStanceBalance(runs, parts.push),
    gateBosses(runs),
    gateRunLength(runs),
    gateEconomy(runs, REFRESH_PRICES, MERCHANT_PRICES.cardBasePriceNew, MERCHANT_PRICES.cardBasePriceUpgrade, [
      priceScaleAt(MERCHANT.visits[0]!, MERCHANT_PRICES),
      priceScaleAt(MERCHANT.visits[1]!, MERCHANT_PRICES),
    ]),
    gateCuts(runs, parts.noCut),
    gateCards(gateRows, allCards().length),
    gateDeterminism(determinism.first, determinism.second),
  ];
  return {
    schemaVersion: 2,
    generatedAt,
    fingerprint,
    gates,
    stances: rows,
    schools: uniqueRuns([...parts.schools, ...parts.stance]).map(run => ({
      stance: run.stance, school: run.mainSchool, seed: run.seed, result: run.result, t: run.t,
      floor: run.floor, level: run.level, kills: run.kills, gold: run.gold, cuts: run.cuts, buys: buysOf(run),
    })),
    bosses: bossRows(runs),
    pressureShape: pressureRows(parts.base),
    economy,
    cuts: {
      average: mean(runs.map(r => r.cuts)),
      cutWinRate,
      neverCutWinRate: neverWinRate,
    },
    cards: parts.cards,
    runs,
  };
}

/** Averages each floor's thirds over the runs that reached it. */
export function pressureRows(runs: readonly BotReport[]): PressureRow[] {
  return [1, 2, 3].flatMap(floor => {
    const seen = runs.flatMap(r => r.fieldDamageThirds.filter(f => f.floor === floor));
    if (seen.length === 0) return [];
    const avg = (i: 0 | 1 | 2) => mean(seen.map(f => f.thirds[i]));
    const [front, middle, last] = [avg(0), avg(1), avg(2)];
    return [{ floor, samples: seen.length, front, middle, last, tightThenLoose: front > middle && middle < last }];
  });
}

/** Percent rendering that survives NaN. */
function pct(value: number): string {
  return Number.isFinite(value) ? `${(value * 100).toFixed(0)}%` : '—';
}

/** Fixed one-decimal number. */
function num(value: number): string {
  return Number.isFinite(value) ? value.toFixed(1) : '—';
}

/** The Chinese summary, conclusion first (plan U4). */
export function summaryMarkdown(report: BalanceReport, baseline: BalanceReport | null): string {
  const failed = report.gates.filter(g => !g.pass);
  const lines: string[] = [];
  lines.push('# 平衡报告', '');
  lines.push(failed.length === 0
    ? '**结论：G1–G8 全部通过，可以交付审查。**'
    : `**结论：${failed.map(g => g.id).join('、')} 未通过，不能交付。**`, '');
  lines.push(`数据指纹：\`${report.fingerprint}\``, '');
  lines.push('## 硬门槛', '', '| 门槛 | 含义 | 实测 | 要求 | 结果 |', '| --- | --- | --- | --- | --- |');
  for (const gate of report.gates) {
    lines.push(`| ${gate.id} | ${gate.label} | ${gate.value} | ${gate.bound} | ${gate.pass ? '通过' : '未通过'} |`);
  }
  lines.push('', '## 双姿态', '', '| 姿态 | 局数 | 胜 | 胜率 |', '| --- | --- | --- | --- |');
  for (const row of report.stances) lines.push(`| ${row.stance} | ${row.runs} | ${row.wins} | ${pct(row.winRate)} |`);
  lines.push('', '## 流派采样', '', '| 姿态 | 主流派 | 种子 | 结果 | 时长 | 层 | 等级 | 击杀 | 金币 | 剪卡 | 购买 |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const row of report.schools) {
    lines.push(`| ${row.stance} | ${row.school} | ${row.seed} | ${row.result} | ${row.t.toFixed(0)}s | ${row.floor} | ${row.level} | ${row.kills} | ${row.gold} | ${row.cuts} | ${row.buys} |`);
  }
  lines.push('', '## BOSS', '', '| BOSS | 场次 | 中位 | P90 | 最短 |', '| --- | --- | --- | --- | --- |');
  for (const row of report.bosses) {
    lines.push(`| ${row.boss} | ${row.fights} | ${row.median.toFixed(0)}s | ${row.p90.toFixed(0)}s | ${row.min.toFixed(0)}s |`);
  }
  lines.push('', '## 每层压力形状（观测，不是门槛；调节关闭）', '', '| 层 | 样本 | 前三分之一 | 中三分之一 | 后三分之一 | 先紧后松 |', '| --- | --- | --- | --- | --- | --- |');
  for (const row of report.pressureShape) {
    lines.push(`| ${row.floor} | ${row.samples} | ${pct(row.front)} | ${pct(row.middle)} | ${pct(row.last)} | ${row.tightThenLoose ? '是' : '否'} |`);
  }
  lines.push('', '## 经济与剪卡', '');
  lines.push(`- 到访 ${report.economy.arrivals} 次，购买 ${report.economy.purchases} 次，删卡 ${report.economy.deletes} 次，刷新 ${report.economy.refreshes} 次，回血 ${report.economy.heals} 次，花费 ${report.economy.goldSpent} 金`);
  lines.push(`- 平均每次到访购买 ${num(report.economy.avgBuysPerVisit)} 件，最高结余 ${report.economy.maxGoldLeft} 金`);
  lines.push(`- 第三层每分钟收入中位 ${num(report.economy.lateGoldPerMinute)} 金；远程小怪弹丸占受到伤害 ${(report.economy.rangedShare * 100).toFixed(1)}%（目标 ≤ 15%）`);
  lines.push(`- 刷新价 ${report.economy.refreshPrices.join(' / ')}`);
  // 两行观测（KTD5）：这几个数不做门禁，只用于下一轮试玩对表。
  lines.push(`- 卡价折合分钟收入（开局 ${POWER_TIMES[0]}s / 中段 ${POWER_TIMES[1]}s / 第 25 分钟 ${POWER_TIMES[2]}s，含封顶最坏档）：${report.economy.powerMinutes.map(value => `${num(value)} 分钟`).join(' / ')}`);
  lines.push(`- 局末结余占比：${pct(report.economy.leftoverShare)}（赚到的金里没花掉的部分，观测项）`);
  for (const row of report.economy.visitIncome) {
    lines.push(`- 第 ${row.visit} 次到访结束累计收入（${row.samples} 局）：P10 ${num(row.p10)}，中位 ${num(row.median)}，P90 ${num(row.p90)} 金`);
  }
  lines.push(`- 平均剪卡 ${num(report.cuts.average)} 次；有剪卡胜率 ${pct(report.cuts.cutWinRate)}，从不剪卡 ${pct(report.cuts.neverCutWinRate)}`);
  const exempt = report.cards.filter(c => c.exempted !== null);
  lines.push('', '## 单卡审计', '');
  lines.push(`- 覆盖 ${report.cards.length} 张卡；豁免 ${exempt.length} 张（上限 ${GATE_BOUNDS.exemptionsMax}）`);
  for (const card of exempt) lines.push(`  - ${card.id}：${card.exempted}`);
  if (baseline) {
    lines.push('', '## 调参前基线 vs 终态', '', '| 指标 | 基线 | 终态 |', '| --- | --- | --- |');
    const baseRows = new Map(baseline.stances.map(row => [row.stance, row]));
    for (const row of report.stances) {
      const before = baseRows.get(row.stance);
      lines.push(`| ${row.stance} 胜率 | ${before ? pct(before.winRate) : '—'} | ${pct(row.winRate)} |`);
    }
    const baseBoss = new Map(baseline.bosses.map(row => [row.boss, row]));
    for (const row of report.bosses) {
      const before = baseBoss.get(row.boss);
      lines.push(`| ${row.boss} 中位时长 | ${before ? `${before.median.toFixed(0)}s` : '—'} | ${row.median.toFixed(0)}s |`);
    }
    const baseWin = baseline.runs.find(run => run.result === 'victory');
    lines.push(`| 通关中位时长 | ${baseline.runs.some(r => r.result === 'victory') ? `${percentile(baseline.runs.filter(r => r.result === 'victory').map(r => r.t), 0.5).toFixed(0)}s` : '无通关'} | ${report.runs.some(r => r.result === 'victory') ? `${percentile(report.runs.filter(r => r.result === 'victory').map(r => r.t), 0.5).toFixed(0)}s` : '无通关'} |`);
    if (baseWin) lines.push(`| 基线首胜种子 | ${baseWin.seed} | — |`);
  }
  lines.push('');
  return `${lines.join('\n')}\n`;
}
