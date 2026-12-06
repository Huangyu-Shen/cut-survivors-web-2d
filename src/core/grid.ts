/** Finds what is near a point without comparing it with everything. */
export interface Grid {
  /** Forgets every point. */
  clear(): void;
  /** Adds a point under an id below the grid's capacity, once per clear. */
  insert(id: number, x: number, y: number): void;
  /** Writes the ids within r of (x, y) into out and returns how many, at most out's length. */
  query(x: number, y: number, r: number, out: Int32Array): number;
}

/**
 * A grid of square cells over a width by height field. Points outside it count
 * to the border cells. Nothing is allocated after this: rebuild it every step
 * with clear and insert.
 *
 * @example
 * const grid = makeGrid(1600, 900, 32, 2000), near = new Int32Array(64);
 * grid.insert(0, 10, 10);
 * const n = grid.query(12, 12, 8, near); // n === 1, near[0] === 0
 */
export function makeGrid(width: number, height: number, cell: number, capacity: number): Grid {
  const cols = Math.ceil(width / cell), rows = Math.ceil(height / cell);
  const head = new Int32Array(cols * rows).fill(-1); // the last id put in each cell
  const next = new Int32Array(capacity); // the id put in the same cell before this one
  const px = new Float64Array(capacity), py = new Float64Array(capacity);
  const column = (x: number): number => Math.max(0, Math.min(cols - 1, Math.floor(x / cell)));
  const row = (y: number): number => Math.max(0, Math.min(rows - 1, Math.floor(y / cell)));
  return {
    clear() { head.fill(-1); },
    insert(id, x, y) {
      const c = row(y) * cols + column(x);
      px[id] = x; py[id] = y;
      next[id] = head[c]!; head[c] = id;
    },
    query(x, y, r, out) {
      let found = 0;
      const lastRow = row(y + r), lastColumn = column(x + r), r2 = r * r;
      for (let cy = row(y - r); cy <= lastRow; cy++) {
        for (let cx = column(x - r); cx <= lastColumn; cx++) {
          for (let id = head[cy * cols + cx]!; id >= 0; id = next[id]!) {
            const dx = px[id]! - x, dy = py[id]! - y;
            if (dx * dx + dy * dy > r2) continue;
            if (found === out.length) return found;
            out[found++] = id;
          }
        }
      }
      return found;
    },
  };
}
