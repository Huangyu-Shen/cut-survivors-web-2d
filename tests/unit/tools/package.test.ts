import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildName, checkBalance, copyExtras, packageGame } from '../../../tools/package.mjs';

const version = '0.1.0';
const time = new Date(2026, 0, 6, 9, 5); // local time, every part needs its zero
const fingerprint = 'a'.repeat(64);
const summaryWith = (finger: string, verdict = 'G1–G8 全部通过，可以交付审查。'): string =>
  `# 平衡报告\n\n数据指纹：\`${finger}\`\n\n**结论：${verdict}**\n`;

/** Runs packaging with the given step failing, and records what happened. */
function attempt(failing?: string, summary = summaryWith(fingerprint), have: (path: string) => boolean = () => true) {
  const ran: string[] = [], copies: [string, string][] = [];
  const result = packageGame({
    version, time,
    run: script => { ran.push(script); return script !== failing; },
    copy: (from, to) => { copies.push([from, to]); },
    verifyBalance: () => checkBalance({ summary, fingerprint }),
    copyExtras,
    have,
  });
  return { result, ran, copies };
}

describe('buildName', () => {
  it('puts the same version, date and time in the label and the file name', () => {
    expect(buildName(version, time)).toEqual({
      label: 'v0.1.0 · 2026-01-06 09:05',
      file: 'CutSurvivor-v0.1.0-20260106-0905.html',
    });
  });
});

describe('checkBalance', () => {
  it('passes only when the summary names the current data fingerprint', () => {
    expect(checkBalance({ summary: summaryWith(fingerprint), fingerprint })).toBeNull();
  });

  it('refuses a summary without a fingerprint and tells the runner to run balance', () => {
    const why = checkBalance({ summary: '# 平衡报告\n\n没有指纹行\n', fingerprint });
    expect(why).toContain('先跑 npm run balance');
    expect(checkBalance({ summary: '', fingerprint })).toContain('先跑 npm run balance');
  });

  it('refuses a summary that names different data', () => {
    const why = checkBalance({ summary: summaryWith('b'.repeat(64)), fingerprint });
    expect(why).toContain('先跑 npm run balance');
  });
});

describe('packageGame', () => {
  it('copies the built file and its two companions once when every step passes', () => {
    const { result, ran, copies } = attempt();
    expect(result.ok).toBe(true);
    expect(ran).toEqual(['typecheck', 'test:unit', 'build:single', 'build:stress', 'test:browser']);
    expect(copies).toEqual([
      [join('dist-single', 'index.html'), join('release', 'CutSurvivor-v0.1.0-20260106-0905.html')],
      [join('production', 'qa', 'evidence', 'balance', 'summary.md'), join('release', 'CutSurvivor-v0.1.0-20260106-0905.balance.md')],
      ['FRIEND-GUIDE.md', join('release', 'CutSurvivor-v0.1.0-20260106-0905.说明.md')],
    ]);
  });

  it('refuses to package when the balance summary has no fingerprint', () => {
    const { result, ran, copies } = attempt(undefined, '# 平衡报告\n\n没有指纹行\n');
    expect(result.ok).toBe(false);
    expect((result as { failed: string }).failed).toContain('先跑 npm run balance');
    expect(ran, 'no step runs before the refusal').toEqual([]);
    expect(copies).toEqual([]);
  });

  it('refuses to package when the summary names different data', () => {
    const { result, ran, copies } = attempt(undefined, summaryWith('b'.repeat(64)));
    expect(result.ok).toBe(false);
    expect((result as { failed: string }).failed).toContain('先跑 npm run balance');
    expect(ran).toEqual([]);
    expect(copies).toEqual([]);
  });

  it('refuses to package when the summary conclusion is not G1–G8 全部通过', () => {
    const failing = summaryWith(fingerprint, 'G1、G3 未通过，不能交付。');
    expect(checkBalance({ summary: failing, fingerprint }), 'the failing conclusion is caught').toContain('先跑 npm run balance');
    expect(checkBalance({ summary: `数据指纹：\`${fingerprint}\`\n`, fingerprint }), 'a summary without a conclusion is caught too').toContain('先跑 npm run balance');
    const { result, ran, copies } = attempt(undefined, failing);
    expect(result.ok).toBe(false);
    expect((result as { failed: string }).failed).toContain('先跑 npm run balance');
    expect(ran, 'no step runs').toEqual([]);
    expect(copies, 'nothing is copied').toEqual([]);
  });

  it('refuses to copy anything when a companion file is missing', () => {
    const { result, ran, copies } = attempt(undefined, undefined, path => path !== 'FRIEND-GUIDE.md');
    expect(result.ok).toBe(false);
    expect((result as { failed: string }).failed).toContain('FRIEND-GUIDE.md');
    expect(ran, 'no step runs').toEqual([]);
    expect(copies, 'no half-set is left in release/').toEqual([]);
  });

  it('stops at a failing step, names it and copies nothing', () => {
    const { result, ran, copies } = attempt('test:unit');
    expect(result).toEqual({ ok: false, failed: '单元测试' });
    expect(ran).toEqual(['typecheck', 'test:unit']);
    expect(copies, 'neither the HTML nor its companions are copied').toEqual([]);
  });
});

describe('version record', () => {
  it('has the current package version at the top of CHANGELOG.md', () => {
    const current = (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version;
    const top = /^## (\d+\.\d+\.\d+)/m.exec(readFileSync('CHANGELOG.md', 'utf8'))?.[1];
    expect(top, '升版本号时在 CHANGELOG.md 顶部加一条同号记录').toBe(current);
  });
});
