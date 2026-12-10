// Damage per source card, for the damage panel, the report and the balance runs.
import type { EnemyHit } from './damage';

/** Running totals for one source of damage. */
export interface DamageBarrel {
  effective: number;
  overkill: number;
  hits: number;
  kills: number;
}

/** Totals per card slot; the index is the card's place in the run. */
export interface DamageRecord {
  effective: Float64Array;
  overkill: Float64Array;
  hits: Uint32Array;
  /** Enemies this source finished off. */
  kills: Uint32Array;
  /** Run seconds at which the source's card was gained. */
  since: Float64Array;
  /** Card id bound to each source index; a hole leaves the slot unbound (plan U7/KTD7). */
  keys: string[];
  /** Bomb pickup damage, which belongs to no card (plan U7/KTD7). */
  bomb: DamageBarrel;
}

/** An empty record for at most sources cards. */
export function makeRecord(sources: number): DamageRecord {
  return {
    effective: new Float64Array(sources),
    overkill: new Float64Array(sources),
    hits: new Uint32Array(sources),
    kills: new Uint32Array(sources),
    since: new Float64Array(sources),
    keys: [],
    bomb: { effective: 0, overkill: 0, hits: 0, kills: 0 },
  };
}

/** Doubles the fixed arrays until `source` fits; the old fixed 32 slots dropped later
 *  sources entirely (plan U7/KTD7). */
function growRecord(record: DamageRecord, source: number): void {
  let size = Math.max(1, record.effective.length);
  while (size <= source) size *= 2;
  const effective = new Float64Array(size);
  effective.set(record.effective);
  const overkill = new Float64Array(size);
  overkill.set(record.overkill);
  const hits = new Uint32Array(size);
  hits.set(record.hits);
  const kills = new Uint32Array(size);
  kills.set(record.kills);
  const since = new Float64Array(size);
  since.set(record.since);
  record.effective = effective;
  record.overkill = overkill;
  record.hits = hits;
  record.kills = kills;
  record.since = since;
}

/** Adds one hit to its source's totals, growing the record when the source is new. */
export function recordHit(record: DamageRecord, source: number, hit: Pick<EnemyHit, 'effective' | 'overkill'>, killed = false): void {
  if (!Number.isInteger(source) || source < 0) return;
  if (source >= record.effective.length) growRecord(record, source);
  record.effective[source]! += hit.effective;
  record.overkill[source]! += hit.overkill;
  record.hits[source]! += 1;
  if (killed) record.kills[source]! += 1;
}

/** Binds a card id to its source index so attribution survives after the card list
 *  changes (plan U7/KTD7). */
export function bindSource(record: DamageRecord, source: number, cardId: string, time = 0): void {
  if (!Number.isInteger(source) || source < 0) return;
  if (source >= record.effective.length) growRecord(record, source);
  if (record.keys[source] !== cardId) record.since[source] = time;
  while (record.keys.length <= source) record.keys.push('');
  record.keys[source] = cardId;
}
