// M3 gate: the whole roster is live. Every card has all five levels, nothing waits in
// the pending list, and every acceptance example has a test that names it (Covers AE…).
// The effect check proves each level acts; this file proves the pool itself is complete.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MAX_LEVEL, ROSTER, allCards } from '../../../src/content';
import pendingFile from '../../../data/card_pending.json';
import { SKIP_PATTERN } from '../tools/skip-pattern';

const CARDS = allCards();
const ROSTER_SIZE = 28;
const TOTAL_LEVELS = ROSTER_SIZE * MAX_LEVEL;

/** Every test file's text, so acceptance-example markers can be looked up without running them. */
function testFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? testFiles(path) : /\.(test|spec)\.ts$/.test(name) ? [path] : [];
  });
}
const TEXTS = testFiles('tests').map(path => readFileSync(path, 'utf8'));

describe('the full card pool is live', () => {
  it('holds every roster card with all five levels', () => {
    expect(ROSTER).toHaveLength(ROSTER_SIZE);
    expect(CARDS).toHaveLength(ROSTER.length);
    for (const card of CARDS) expect(card.levels.length, `${card.id} levels`).toBe(MAX_LEVEL);
    expect(CARDS.reduce((n, c) => n + c.levels.length, 0)).toBe(TOTAL_LEVELS);
  });

  it('matches the roster one for one with nothing pending', () => {
    expect(pendingFile.pending).toEqual([]);
    expect(CARDS.map(c => c.id).sort()).toEqual(ROSTER.map(c => c.id).sort());
  });

  it('names every acceptance example in a test', () => {
    for (let n = 1; n <= 6; n++) {
      const marker = `Covers AE${n}.`;
      expect(TEXTS.some(text => text.includes(marker)), `missing ${marker}`).toBe(true);
    }
  });

  it('keeps the skipped-test guard able to catch a new skip', () => {
    // Built in pieces so this probe is not itself a skip (the guard scans test text).
    const probe = 'it' + '.skip' + '(';
    expect(new RegExp(SKIP_PATTERN.source).test(probe)).toBe(true);
  });
});
