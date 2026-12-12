import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// The hidden difficulty adjustment must never reach what a player reads or sees: no screen,
// report, codex page or UI text may name it or read it. Only the run configuration may carry
// the table into the game (it injects the data file and nothing else).
const BANNED = /difficult|strain|难度/i;
const ALLOWED_FILES = new Set(['src/app/run-config.ts']);

const files = (dir: string): string[] => readdirSync(dir, { recursive: true, encoding: 'utf8' })
  .filter(f => /\.[cm]?[jt]sx?$/.test(f))
  .map(f => join(dir, f).replaceAll('\\', '/'));

describe('hidden difficulty', () => {
  const visible = ['src/app', 'src/render', 'src/audio'].flatMap(files).filter(f => !ALLOWED_FILES.has(f));

  it('is not read or named by any screen, report, codex page or sound code', () => {
    const offenders = visible.filter(f => BANNED.test(readFileSync(f, 'utf8')));
    expect(offenders, 'player-visible code must not reference the difficulty adjustment').toEqual([]);
  });

  it('is not named in any player-facing text table', () => {
    for (const f of ['data/ui_text.json', 'data/stats_view.json']) {
      expect(BANNED.test(readFileSync(f, 'utf8')), f).toBe(false);
    }
  });

  it('lets run-config carry only the table and nothing that reads the level', () => {
    const text = readFileSync('src/app/run-config.ts', 'utf8');
    expect(text).not.toMatch(/difficulty\.level|difficultyScale|strain/i);
  });

  it('catches a stray reference (the scan is not blind)', () => {
    expect(BANNED.test('const x = run.difficulty.level;')).toBe(true);
    expect(BANNED.test('今日难度：简单')).toBe(true);
  });
});
