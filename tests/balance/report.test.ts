// U4: assemble the parts the sweeps wrote, prove reproduction with a duplicate
// run (G8), write report.json/summary.md, then assert every gate.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fingerprintData } from '../../tools/balance-fingerprint.mjs';
import { playRun, type BotReport } from './bot';
import type { CardAuditRow } from './probe';
import {
  BASELINE_PATH, EVIDENCE_DIR, REPORT_PATH, SUMMARY_PATH, buildReport, readPart, readPartFingerprint,
  summaryMarkdown, type BalanceParts, type BalanceReport,
} from './report';
import { GATE_BOUNDS } from './gates';
import { PLAY_SCHOOLS } from './schools';

function required<T>(name: string): T {
  const part = readPart<T>(name);
  if (part === null) throw new Error(`missing part "${name}" — run the sweep tests before the report`);
  return part;
}

describe('balance report', () => {
  it('assembles the report and passes every gate', () => {
    const current = fingerprintData();
    const partNames = ['stationary', 'stance', 'push', 'base', 'noCut', ...PLAY_SCHOOLS.map(school => `school-${school}`), 'cards'];
    for (const name of partNames) {
      expect(readPartFingerprint(name), `part "${name}" is stale — rerun the sweep tests`).toBe(current);
    }
    const schools = PLAY_SCHOOLS.flatMap(school => required<BotReport[]>(`school-${school}`));
    const parts: BalanceParts = {
      stationary: required<BotReport[]>('stationary'),
      stance: required<BotReport[]>('stance'),
      push: required<BotReport[]>('push'),
      base: required<BotReport[]>('base'),
      noCut: required<BotReport[]>('noCut'),
      schools,
      cards: required<CardAuditRow[]>('cards'),
    };
    // G8: a short identical pair is enough to catch rng or iteration leaks.
    const pairRun = { seed: 1, character: 'sword-precision', mainSchool: 'shot', limit: 240 } as const;
    const first = playRun(pairRun), second = playRun(pairRun);
    const report = buildReport(parts, fingerprintData(), new Date().toISOString(), { first, second });
    // B4 regression: the shop policy must really refresh, not leave that branch
    // dead behind usefulLeft. The price ladder itself is pinned by
    // tests/unit/balance/shop-policy.test.ts. Asserted before the summary is
    // written: a failing bot must never leave a "全部通过" conclusion behind for
    // the package fingerprint gate to read.
    const refreshes = report.runs.reduce((sum, run) => sum + run.merchant.refreshes, 0);
    expect(refreshes, 'the bot never refreshed a shelf').toBeGreaterThan(0);
    // U4: 两行经济观测必须来自这一轮真实运行（KTD5，不做 pass/fail）。
    const summary = summaryMarkdown(report, existsSync(BASELINE_PATH)
      ? JSON.parse(readFileSync(BASELINE_PATH, 'utf8')) as BalanceReport
      : null);
    expect(summary).toMatch(/- 卡价折合分钟收入（开局 0s.*：\d+\.\d 分钟 \/ \d+\.\d 分钟 \/ \d+\.\d 分钟/);
    expect(summary).toMatch(/- 局末结余占比：\d+%（[^）]*）/);
    expect(report.economy.leftoverShare).toBeGreaterThanOrEqual(0);
    expect(report.economy.powerMinutes).toHaveLength(3);
    // Cutting needs level-ups: the bot must level often enough, and early enough to cut in the first minutes.
    const levelUps = report.runs.reduce((sum, run) => sum + run.level - 1, 0) / report.runs.length;
    expect(levelUps, 'average level-ups per run').toBeGreaterThanOrEqual(GATE_BOUNDS.levelUpsPerRunMin);
    expect(playRun({ seed: 1, character: 'sword-precision', mainSchool: 'shot', limit: GATE_BOUNDS.firstLevelUpWithin }).level, 'level reached in the first minutes').toBeGreaterThanOrEqual(2);
    const baseline = existsSync(BASELINE_PATH)
      ? JSON.parse(readFileSync(BASELINE_PATH, 'utf8')) as BalanceReport
      : null;
    mkdirSync(EVIDENCE_DIR, { recursive: true });
    writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`);
    writeFileSync(SUMMARY_PATH, summaryMarkdown(report, baseline));
    for (const gate of report.gates) {
      expect(gate.pass, `${gate.id} ${gate.label}: ${gate.value} | 要求 ${gate.bound}`).toBe(true);
    }
  }, 1_800_000);
});
