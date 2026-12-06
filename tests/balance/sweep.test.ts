// Prints how a scripted player fares over fixed seeds, and saves the report. Run: npm run balance
import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { playRun, type BotReport } from './bot';

const SEEDS = [1, 2, 3, 4, 5, 6];

describe('whole-run balance', () => {
  it('a hero who stands still loses on the first floor', () => {
    for (const seed of SEEDS.slice(0, 3)) {
      const r = playRun({ seed, stationary: true });
      expect(r.result, `seed ${seed}`).toBe('defeat');
      expect(r.floor).toBe(1);
    }
  });

  it('reports how the scripted player fares', () => {
    const reports: BotReport[] = SEEDS.map(seed => playRun({ seed }));
    mkdirSync('production/qa/evidence/balance', { recursive: true });
    writeFileSync('production/qa/evidence/balance/report.json', JSON.stringify(reports, null, 2));
    expect(reports).toHaveLength(SEEDS.length);
  });
});
