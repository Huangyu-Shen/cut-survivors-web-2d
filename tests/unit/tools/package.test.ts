import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildName, packageGame } from '../../../tools/package.mjs';

const version = '0.1.0';
const time = new Date(2026, 0, 6, 9, 5); // local time, every part needs its zero

/** Runs packaging with the given step failing, and records what happened. */
function attempt(failing?: string) {
  const ran: string[] = [], copies: [string, string][] = [];
  const result = packageGame({
    version, time,
    run: script => { ran.push(script); return script !== failing; },
    copy: (from, to) => { copies.push([from, to]); },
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

describe('packageGame', () => {
  it('copies the built file into release/ once when every step passes', () => {
    const { result, copies } = attempt();
    expect(result.ok).toBe(true);
    expect(copies).toEqual([[join('dist-single', 'index.html'), join('release', 'CutSurvivor-v0.1.0-20260106-0905.html')]]);
  });

  it('stops at a failing step, names it and copies nothing', () => {
    const { result, ran, copies } = attempt('test:unit');
    expect(result).toEqual({ ok: false, failed: '单元测试' });
    expect(ran).toEqual(['typecheck', 'test:unit']);
    expect(copies).toEqual([]);
  });
});
