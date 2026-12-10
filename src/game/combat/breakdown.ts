// Damage attribution aggregated by card for the pause summary, damage panel and
// report (plan KTD7). Source slots are bound to card ids at run creation and on
// every card gain; the bomb pickup has its own bucket (plan U7).
import type { Run } from '../world/run';

/** One card (or unbound source slot) in the damage ranking. */
export interface DamageBreakdownRow {
  /** Card id when the source resolves to a held card, `bomb` for the bomb pickup,
   *  otherwise `slot:<index>`. */
  key: string;
  cardId?: string;
  /** Damage that removed enemy HP. */
  effective: number;
  overkill: number;
  hits: number;
  kills: number;
  /** Run seconds at which the card was gained; 0 for unbound sources. */
  since: number;
  /** Share of the run's total effective damage, 0..1. */
  share: number;
  /** True when the card has been cut and sealed (it still deals damage). */
  sealed: boolean;
}

/** The full ranking plus its total, already sorted for display. */
export interface DamageBreakdown {
  total: number;
  rows: DamageBreakdownRow[];
}

/**
 * Aggregates `run.damageRecord` by card id (bound at creation and card gain, with a
 * `cardStates` fallback for unbound slots), adds the bomb bucket, omits rows with
 * zero hits and sorts by effective damage descending, ties by key (plan KTD7).
 */
export function damageBreakdown(run: Run): DamageBreakdown {
  const merged = new Map<string, { cardId?: string; effective: number; overkill: number; hits: number; kills: number; since: number }>();
  const record = run.damageRecord;
  for (let i = 0; i < record.effective.length; i++) {
    if ((record.hits[i] ?? 0) <= 0) continue;
    const cardId = record.keys[i] || run.cardStates.find(s => s.source === i)?.card.id;
    const key = cardId ?? `slot:${i}`;
    const row = merged.get(key) ?? { cardId, effective: 0, overkill: 0, hits: 0, kills: 0, since: record.since[i] ?? 0 };
    row.effective += record.effective[i] ?? 0;
    row.overkill += record.overkill[i] ?? 0;
    row.hits += record.hits[i] ?? 0;
    row.kills += record.kills[i] ?? 0;
    row.since = Math.min(row.since, record.since[i] ?? 0);
    merged.set(key, row);
  }
  if (record.bomb.hits > 0) {
    merged.set('bomb', { effective: record.bomb.effective, overkill: record.bomb.overkill, hits: record.bomb.hits, kills: record.bomb.kills, since: 0 });
  }
  let total = 0;
  for (const row of merged.values()) total += row.effective;
  const rows: DamageBreakdownRow[] = [...merged.entries()].map(([key, row]) => ({
    key,
    cardId: row.cardId,
    effective: row.effective,
    overkill: row.overkill,
    hits: row.hits,
    kills: row.kills,
    since: row.since,
    share: total > 0 ? row.effective / total : 0,
    sealed: row.cardId ? run.cards.sealed.includes(row.cardId) : false,
  }));
  rows.sort((a, b) => b.effective - a.effective || a.key.localeCompare(b.key));
  return { total, rows };
}
