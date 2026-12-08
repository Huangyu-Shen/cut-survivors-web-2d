// Damage attribution aggregated by card for the pause summary, damage panel and
// report (plan KTD7). M1 ships the aggregation only; source binding, record
// growth and the bomb bucket arrive with U7, so this reads the existing record.
import type { Run } from '../world/run';

/** One card (or unbound source slot) in the damage ranking. */
export interface DamageBreakdownRow {
  /** Card id when the source resolves to a held card, otherwise `slot:<index>`. */
  key: string;
  cardId?: string;
  /** Damage that removed enemy HP. */
  effective: number;
  overkill: number;
  /** Share of the run's total effective card damage, 0..1. */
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
 * Aggregates `run.damageRecord` by card id, falling back to the state whose
 * `source` matches the record index; rows with zero hits are omitted. Sorted by
 * effective damage descending, ties by key (plan KTD7).
 */
export function damageBreakdown(run: Run): DamageBreakdown {
  const merged = new Map<string, { cardId?: string; effective: number; overkill: number }>();
  const record = run.damageRecord;
  for (let i = 0; i < record.effective.length; i++) {
    if ((record.hits[i] ?? 0) <= 0) continue;
    const state = run.cardStates.find(s => s.source === i);
    const cardId = state?.card.id;
    const key = cardId ?? `slot:${i}`;
    const row = merged.get(key) ?? { cardId, effective: 0, overkill: 0 };
    row.effective += record.effective[i] ?? 0;
    row.overkill += record.overkill[i] ?? 0;
    merged.set(key, row);
  }
  let total = 0;
  for (const row of merged.values()) total += row.effective;
  const rows: DamageBreakdownRow[] = [...merged.entries()].map(([key, row]) => ({
    key,
    cardId: row.cardId,
    effective: row.effective,
    overkill: row.overkill,
    share: total > 0 ? row.effective / total : 0,
    sealed: row.cardId ? run.cards.sealed.includes(row.cardId) : false,
  }));
  rows.sort((a, b) => b.effective - a.effective || a.key.localeCompare(b.key));
  return { total, rows };
}
