// The collection: which cards and BOSSES the player has met, kept across runs.
// Stored under its own key, so resetting the guides never erases it (plan KTD11).

/** Everything unlocked so far. Both lists hold stable ids; order is insertion. */
export interface CodexState {
  readonly seenCards: string[];
  readonly seenBosses: string[];
}

/** The storage key; must stay separate from cut-survivors.prefs.v1. */
export const CODEX_KEY = 'cut-survivors.codex.v1';

/** The collection store behind loadCodex / unlockCodex. */
export interface CodexStore {
  /** Everything unlocked so far: memory merged with storage; never throws. */
  load(): CodexState;
  /** Adds ids and writes only when one of them is new; never throws. */
  unlock(patch: Partial<CodexState>): CodexState;
}

const EMPTY: CodexState = { seenCards: [], seenBosses: [] };

function strings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id): id is string => typeof id === 'string' && id.length > 0))];
}

function sanitize(raw: unknown): CodexState {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return { seenCards: strings(o.seenCards), seenBosses: strings(o.seenBosses) };
}

/** Both lists as a fresh, deduplicated copy. */
function copy(state: CodexState): CodexState {
  return { seenCards: [...state.seenCards], seenBosses: [...state.seenBosses] };
}

function union(a: readonly string[], b: readonly string[]): string[] {
  return [...new Set([...a, ...b])];
}

/**
 * @param storage the Storage to use; a getter, since merely reading
 *   `localStorage` can throw. Returns undefined when there is none.
 *
 * @example
 * const codex = createCodexStore(() => globalThis.localStorage);
 * codex.unlock({ seenCards: ['w_homing'], seenBosses: ['hunter'] });
 */
export function createCodexStore(storage: () => Storage | undefined): CodexStore {
  let memory: CodexState | null = null;
  // Every step asks for a sync, so a re-read parses only when the raw text changed.
  let lastText: string | null | undefined;
  let lastStored: CodexState = EMPTY;
  const read = (): CodexState => {
    let text: string | null;
    try { text = storage()?.getItem(CODEX_KEY) ?? null; } catch { return lastStored; }
    if (text === lastText) return lastStored;
    lastText = text;
    try { lastStored = text ? sanitize(JSON.parse(text)) : EMPTY; } catch { lastStored = EMPTY; }
    return lastStored;
  };
  const write = (state: CodexState): void => {
    try {
      const text = JSON.stringify(state);
      storage()?.setItem(CODEX_KEY, text);
      lastText = text;
      lastStored = state;
    } catch { /* memory only */ }
  };
  const load = (): CodexState => {
    const stored = read();
    memory = memory
      ? { seenCards: union(memory.seenCards, stored.seenCards), seenBosses: union(memory.seenBosses, stored.seenBosses) }
      : copy(stored);
    return copy(memory);
  };
  const unlock = (patch: Partial<CodexState>): CodexState => {
    const current = load();
    const seenCards = union(current.seenCards, strings(patch.seenCards));
    const seenBosses = union(current.seenBosses, strings(patch.seenBosses));
    if (seenCards.length === current.seenCards.length && seenBosses.length === current.seenBosses.length) {
      return current;
    }
    memory = { seenCards, seenBosses };
    write(memory);
    return copy(memory);
  };
  return { load, unlock };
}

const store = createCodexStore(() => globalThis.localStorage);

/** The collection from the page's storage, or memory when storage is blocked. */
export const loadCodex = (): CodexState => store.load();
/** Adds ids to the collection and persists them; writes only when something is new. */
export const unlockCodex = (patch: Partial<CodexState>): CodexState => store.unlock(patch);
