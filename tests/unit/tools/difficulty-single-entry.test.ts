import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Enemy strength is decided in src/game/difficulty and nowhere else. The floor columns and the
// rage growth live in data/difficulty.json; code that still reads the old per-floor fields or
// the per-minute growth outside the difficulty module is a second place deciding it.
const BANNED = /\b(hpMultiplier|damageMultiplier|hpPerMinute|damagePerMinute)\b|rageMultipliers\s*\(/;
const ALLOWED = ['src/content/', 'src/game/difficulty/'];

const sources = (): string[] => readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter(f => /\.[cm]?[jt]sx?$/.test(f))
  .map(f => join('src', f).replaceAll('\\', '/'))
  .filter(f => !ALLOWED.some(prefix => f.startsWith(prefix)));

describe('the difficulty entry', () => {
  it('is the only place that reads a floor\'s strength or the rage growth', () => {
    const offenders = sources().filter(f => BANNED.test(readFileSync(f, 'utf8')));
    expect(offenders, 'read enemy strength through difficultyScale / moveDamageScale / baseDamageScale from src/game/difficulty').toEqual([]);
  });

  it('catches a stray read (the scan is not blind)', () => {
    expect(BANNED.test('const x = layer.hpMultiplier * 2;')).toBe(true);
    expect(BANNED.test('rageMultipliers(layer, t)')).toBe(true);
    expect(BANNED.test('difficultyScale(run).hp')).toBe(false);
  });
});
