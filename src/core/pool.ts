/** Slots for a fixed number of entities, whose values live in the caller's own arrays. */
export interface Pool {
  readonly capacity: number;
  /** Slots in use. */
  readonly count: number;
  /** One past the highest slot ever taken since clear: loops stop here. */
  readonly end: number;
  /** 1 for a slot in use. */
  readonly alive: Uint8Array;
  /** A free slot, now in use, or -1 when none is left. */
  take(): number;
  /** Gives a slot back; a free slot stays as it is. */
  free(slot: number): void;
  /** Gives every slot back. */
  clear(): void;
}

/**
 * Makes a pool; nothing is allocated after this.
 *
 * @example
 * const pool = makePool(100), x = new Float32Array(100);
 * const i = pool.take();
 * if (i >= 0) x[i] = 5;
 * for (let j = 0; j < pool.end; j++) if (pool.alive[j]) x[j]! += 1;
 */
export function makePool(capacity: number): Pool {
  const alive = new Uint8Array(capacity);
  const freed = new Int32Array(capacity);
  let freedCount = 0, end = 0, count = 0;
  return {
    capacity,
    alive,
    get count() { return count; },
    get end() { return end; },
    take() {
      let slot: number;
      if (freedCount > 0) slot = freed[--freedCount]!;
      else if (end < capacity) slot = end++;
      else return -1;
      alive[slot] = 1; count++;
      return slot;
    },
    free(slot) {
      if (!alive[slot]) return;
      alive[slot] = 0; count--;
      freed[freedCount++] = slot;
    },
    clear() { alive.fill(0); freedCount = 0; end = 0; count = 0; },
  };
}
