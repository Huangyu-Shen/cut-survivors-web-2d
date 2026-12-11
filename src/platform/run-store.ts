// The last few runs' data files, kept on this machine so a run is not lost to a
// quick restart or a closed page (plan 0.1.6 U2/KTD5). Every storage touch is
// guarded: a blocked or full store keeps the list in memory for the session.

/** One kept run: its finished file text, ready to save again. */
export interface StoredRun {
  id: string;
  startedAt: string;
  /** A line for the list: stance, time survived, level. */
  label: string;
  finished: boolean;
  text: string;
}

export const RUNS_KEY = 'cut-survivors.runs.v1';

export interface RunStore {
  /** Newest first. */
  list(): StoredRun[];
  /** Adds the run, or replaces the one with its id, and drops the oldest past `keep`. */
  put(run: StoredRun, keep: number): void;
}

function valid(run: unknown): run is StoredRun {
  const o = run as Partial<StoredRun> | null;
  return !!o && typeof o.id === 'string' && typeof o.startedAt === 'string' && typeof o.label === 'string'
    && typeof o.finished === 'boolean' && typeof o.text === 'string';
}

/** @example const store = createRunStore(() => globalThis.localStorage); */
export function createRunStore(storage: () => Storage | undefined): RunStore {
  let memory: StoredRun[] = [];
  const list = (): StoredRun[] => {
    try {
      const text = storage()?.getItem(RUNS_KEY);
      const parsed: unknown = text ? JSON.parse(text) : undefined;
      if (Array.isArray(parsed)) memory = parsed.filter(valid);
    } catch { /* memory only */ }
    return [...memory];
  };
  return {
    list,
    put(run, keep) {
      const rest = list().filter(other => other.id !== run.id);
      const index = list().findIndex(other => other.id === run.id);
      rest.splice(Math.max(0, index), 0, run);
      memory = rest.slice(0, keep);
      // A full store keeps fewer runs rather than none.
      for (let count = memory.length; count > 0; count--) {
        try { storage()?.setItem(RUNS_KEY, JSON.stringify(memory.slice(0, count))); return; } catch { /* try fewer */ }
      }
    },
  };
}

export const runStore: RunStore = createRunStore(() => globalThis.localStorage);
