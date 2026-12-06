/** What happened during the steps since the last clear, for whoever draws or sounds it. */
export interface Events {
  readonly length: number;
  /** Events that did not fit since the last clear. */
  readonly dropped: number;
  readonly kind: Uint8Array;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly value: Int32Array;
  push(kind: number, x: number, y: number, value: number): void;
  /** Empties the buffer; the reader calls it after reading. */
  clear(): void;
}

/**
 * A buffer of at most capacity events; nothing is allocated after this.
 *
 * @example
 * const events = makeEvents(256);
 * events.push(KILL, x, y, 0);
 * for (let i = 0; i < events.length; i++) draw(events.kind[i]!, events.x[i]!, events.y[i]!);
 * events.clear();
 */
export function makeEvents(capacity: number): Events {
  const kind = new Uint8Array(capacity), x = new Float32Array(capacity), y = new Float32Array(capacity), value = new Int32Array(capacity);
  let length = 0, dropped = 0;
  return {
    kind, x, y, value,
    get length() { return length; },
    get dropped() { return dropped; },
    push(k, px, py, v) {
      if (length === capacity) { dropped++; return; }
      kind[length] = k; x[length] = px; y[length] = py; value[length] = v;
      length++;
    },
    clear() { length = 0; dropped = 0; },
  };
}
