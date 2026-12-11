import { describe, expect, it } from 'vitest';
import { damageStats, makeDamageSampler, makeSteadyOrder, type SourceStat } from '../../../src/app/damage-view';
import { allCards } from '../../../src/content';
import { bindSource, recordHit } from '../../../src/game';
import type { Run } from '../../../src/game';

const CARDS = new Map(allCards().map(card => [card.id, card]));
const WEAPONS = allCards().filter(card => card.slot === 'attack').slice(0, 3);
const [A, B, C] = WEAPONS as [typeof WEAPONS[0], typeof WEAPONS[0], typeof WEAPONS[0]];

/** The slice of a run the ranking reads. */
function fakeRun(t = 100): Run {
  return {
    t,
    cardStates: WEAPONS.map((card, source) => ({ card, level: 1, source, wait: 0 })),
    cards: { owned: WEAPONS.map(c => c.id), sealed: [], deleted: [] },
    damageRecord: {
      effective: new Float64Array(8), overkill: new Float64Array(8), hits: new Uint32Array(8),
      kills: new Uint32Array(8), since: new Float64Array(8), keys: [],
      bomb: { effective: 0, overkill: 0, hits: 0, kills: 0 },
    },
  } as unknown as Run;
}

function hit(run: Run, source: number, effective: number, killed = false): void {
  recordHit(run.damageRecord, source, { effective, overkill: 0 }, killed);
}

describe('damage ranking', () => {
  it('lists a weapon that has not hit yet and marks it the weakest', () => {
    const run = fakeRun();
    WEAPONS.forEach((card, i) => bindSource(run.damageRecord, i, card.id));
    hit(run, 0, 50, true);
    hit(run, 1, 20);
    const stats = damageStats(run, makeDamageSampler(30), CARDS);
    expect(stats.map(s => [s.key, s.mark])).toEqual([[A.id, 'best'], [B.id, undefined], [C.id, 'worst']]);
    expect(stats[0]).toMatchObject({ kills: 1, hits: 1, level: 2, dps: 0.5 });
  });

  it('never marks the bomb', () => {
    const run = fakeRun();
    bindSource(run.damageRecord, 0, A.id);
    Object.assign(run.damageRecord.bomb, { effective: 999, hits: 1 });
    hit(run, 0, 10);
    const stats = damageStats(run, makeDamageSampler(30), CARDS);
    expect(stats[0]).toMatchObject({ key: 'bomb', level: null });
    expect(stats[0]!.mark).toBeUndefined();
    expect(stats.find(s => s.key === A.id)!.mark).toBe('best');
  });

  it('counts only the window for the recent figure, and only the time a new card was held', () => {
    const run = fakeRun(0), sampler = makeDamageSampler(30);
    bindSource(run.damageRecord, 0, A.id);
    sampler.sample(run);
    run.t = 10;
    hit(run, 0, 300);
    sampler.sample(run);
    run.t = 70;
    sampler.sample(run);
    hit(run, 0, 60);
    bindSource(run.damageRecord, 1, B.id, 60);
    hit(run, 1, 100);
    const stats = damageStats(run, sampler, CARDS);
    expect(stats.find(s => s.key === A.id)!.recentDps).toBe(2);
    expect(stats.find(s => s.key === B.id)!).toMatchObject({ dps: 10, recentDps: 10 });
  });

  it('moves a row up only once it leads by the margin', () => {
    const row = (key: string, share: number) => ({ key, share }) as SourceStat;
    const order = makeSteadyOrder(0.02);
    const keys = (rows: SourceStat[]) => order(rows).map(s => s.key);
    expect(keys([row('a', 0.51), row('b', 0.49)])).toEqual(['a', 'b']);
    expect(keys([row('b', 0.505), row('a', 0.495)])).toEqual(['a', 'b']);
    expect(keys([row('b', 0.52), row('a', 0.48)])).toEqual(['b', 'a']);
  });
});
