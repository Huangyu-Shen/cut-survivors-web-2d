// Guard (plan KTD13): a skipped test is a promise nobody checks. The one place that
// still skips generated placeholder-card levels is debt (U19 clears it); nothing may
// add another. If this fails, write the test properly instead of skipping it.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Files that may still contain a skip, with how many. Only ever shrinks. */
const DEBT: Readonly<Record<string, number>> = { 'tests/unit/game/cards/effect.test.ts': 1 };

function files(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.(test|spec)\.ts$/.test(name) ? [path] : [];
  });
}

describe('skipped tests', () => {
  it('never grow past the recorded debt', () => {
    const found: Record<string, number> = {};
    for (const file of files('tests')) {
      const hits = (readFileSync(file, 'utf8').match(/\b(?:it|test|describe)\.(?:skip|todo|fixme)\s*\(/g) ?? []).length;
      if (hits > 0) found[file.split('\\').join('/')] = hits;
    }
    for (const [file, hits] of Object.entries(found)) {
      expect(hits, `${file} has more skipped tests than the ${DEBT[file] ?? 0} on record`).toBeLessThanOrEqual(DEBT[file] ?? 0);
    }
  });
});
