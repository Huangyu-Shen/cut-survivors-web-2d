// The damage ranking the in-battle panel and the detailed page share: the run's
// damage record joined with the held weapons, plus a once-a-second sample for
// the recent figure. Reads the run only.
import type { Card } from '../content';
import { damageBreakdown, type Run } from '../game';

/** One damage source as the player sees it. */
export interface SourceStat {
  key: string;
  cardId?: string;
  /** One-based card level; null for the bomb and other cardless sources. */
  level: number | null;
  effective: number;
  overkill: number;
  /** Share of all effective damage, 0..1. */
  share: number;
  hits: number;
  kills: number;
  sealed: boolean;
  /** The game time the source was gained. */
  since: number;
  /** Effective damage per second since the card was gained. */
  dps: number;
  /** The same over the last stretch of play. */
  recentDps: number;
  /** Strongest or weakest of the weapons still held. */
  mark?: 'best' | 'worst';
}

interface Sample { t: number; totals: ReadonlyMap<string, number> }

/** Remembers the totals of each of the last seconds of play. */
export function makeDamageSampler(windowSeconds: number) {
  const samples: Sample[] = [];
  return {
    /** Call after every step; it keeps at most one sample a second. */
    sample(run: Run): void {
      const last = samples[samples.length - 1];
      if (last && Math.floor(run.t) === Math.floor(last.t)) return;
      samples.push({ t: run.t, totals: new Map(damageBreakdown(run).rows.map(row => [row.key, row.effective])) });
      // The newest sample at or before the window's start is the baseline; drop older ones.
      while (samples.length > 1 && samples[1]!.t <= run.t - windowSeconds) samples.shift();
    },
    /** The total a source had when the window began; 0 while the run is younger. */
    before(key: string, now: number): number {
      let total = 0;
      for (const s of samples) {
        if (s.t > now - windowSeconds) break;
        total = s.totals.get(key) ?? 0;
      }
      return total;
    },
    reset(): void { samples.length = 0; },
    windowSeconds,
  };
}
export type DamageSampler = ReturnType<typeof makeDamageSampler>;

/**
 * Every source of damage, largest first, including held weapons that have not
 * hit yet. "Weapon" is an attack-slot card; only those still held are marked.
 */
export function damageStats(run: Run, sampler: DamageSampler, cards: ReadonlyMap<string, Card>): SourceStat[] {
  const rows = new Map(damageBreakdown(run).rows.map(row => [row.key, row]));
  for (const state of run.cardStates) {
    const { id, slot } = state.card;
    if (slot !== 'attack' || rows.has(id)) continue;
    const since = run.damageRecord.since[state.source] ?? 0;
    rows.set(id, { key: id, cardId: id, effective: 0, overkill: 0, hits: 0, kills: 0, since, share: 0, sealed: run.cards.sealed.includes(id) });
  }
  const levels = new Map(run.cardStates.map(state => [state.card.id, state.level + 1]));
  const stats: SourceStat[] = [...rows.values()].map(row => {
    const held = Math.max(1, run.t - row.since);
    return {
      key: row.key,
      ...(row.cardId ? { cardId: row.cardId } : {}),
      level: row.cardId ? levels.get(row.cardId) ?? null : null,
      effective: row.effective,
      overkill: row.overkill,
      share: row.share,
      hits: row.hits,
      kills: row.kills,
      sealed: row.sealed,
      since: row.since,
      dps: row.effective / held,
      recentDps: Math.max(0, row.effective - sampler.before(row.key, run.t)) / Math.min(held, sampler.windowSeconds),
    };
  });
  stats.sort((a, b) => b.effective - a.effective || a.key.localeCompare(b.key));
  const weapons = stats.filter(s => !s.sealed && s.cardId && cards.get(s.cardId)?.slot === 'attack');
  const best = weapons[0], worst = weapons[weapons.length - 1];
  if (best && best.effective > 0) {
    best.mark = 'best';
    if (worst && worst !== best) worst.mark = 'worst';
  }
  return stats;
}

/**
 * Keeps the panel's rows from trading places every refresh: a row moves up only
 * once it leads its neighbour by more than `lead` of all damage.
 */
export function makeSteadyOrder(lead: number): (stats: readonly SourceStat[]) => SourceStat[] {
  let previous: string[] = [];
  return stats => {
    const byKey = new Map(stats.map(s => [s.key, s]));
    const order = previous.flatMap(key => byKey.get(key) ?? []);
    order.push(...stats.filter(s => !previous.includes(s.key)));
    for (let moved = true; moved;) {
      moved = false;
      for (let i = 1; i < order.length; i++) {
        if (order[i]!.share - order[i - 1]!.share <= lead) continue;
        [order[i - 1], order[i]] = [order[i]!, order[i - 1]!];
        moved = true;
      }
    }
    previous = order.map(s => s.key);
    return order;
  };
}
