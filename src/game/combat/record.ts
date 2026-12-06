// Damage per source card, for the damage panel, the report and the balance runs.
import type { EnemyHit } from './damage';

/** Totals per card slot; the index is the card's place in the run. */
export interface DamageRecord {
  effective: Float64Array;
  overkill: Float64Array;
  hits: Uint32Array;
}

/** An empty record for at most sources cards. */
export function makeRecord(sources: number): DamageRecord {
  return { effective: new Float64Array(sources), overkill: new Float64Array(sources), hits: new Uint32Array(sources) };
}

/** Adds one hit to its source's totals. */
export function recordHit(record: DamageRecord, source: number, hit: EnemyHit): void {
  record.effective[source]! += hit.effective;
  record.overkill[source]! += hit.overkill;
  record.hits[source]! += 1;
}
