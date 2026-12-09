// U3: probe every roster card at every level it actually has. The sweep only
// collects; the G7 assertion lives in report.test.ts so one failing gate does
// not stop the other sweeps from producing their parts.
import { describe, expect, it } from 'vitest';
import { allCards } from '../../src/content';
import { auditProbes, probeCard, type ProbeRow } from './probe';
import { writePart } from './report';

describe('card audit', () => {
  it('probes all cards and writes the audit part', () => {
    const cards = allCards();
    const rows: ProbeRow[] = [];
    for (const card of cards) {
      for (let level = 1; level <= card.levels.length; level++) rows.push(probeCard(card, level));
    }
    const audited = auditProbes(rows, cards);
    writePart('cards', audited);
    expect(audited).toHaveLength(cards.length);
  }, 1_500_000);
});
