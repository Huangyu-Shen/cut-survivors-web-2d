// Plan KTD11: the collection lives under its own key, survives a guide reset,
// never throws when storage is blocked, and writes only when an id is new.
import { describe, expect, it } from 'vitest';
import { CODEX_KEY, PREFS_KEY, createCodexStore, createPrefsStore } from '../../../src/platform';

class FakeStorage {
  readonly map = new Map<string, string>();
  writes = 0;
  get length() { return this.map.size; }
  clear() { this.map.clear(); }
  getItem(key: string) { return this.map.get(key) ?? null; }
  key(index: number) { return [...this.map.keys()][index] ?? null; }
  removeItem(key: string) { this.map.delete(key); }
  setItem(key: string, value: string) { this.writes += 1; this.map.set(key, value); }
}

const asStorage = (storage: FakeStorage): Storage => storage as unknown as Storage;

describe('Covers C-AE6. codex store', () => {
  it('Covers C-AE6. stores the collection under its own key', () => {
    const storage = new FakeStorage();
    const codex = createCodexStore(() => asStorage(storage));
    codex.unlock({ seenCards: ['card-a'], seenBosses: ['hunter'] });
    expect(JSON.parse(storage.getItem(CODEX_KEY)!)).toEqual({ seenCards: ['card-a'], seenBosses: ['hunter'] });
    expect(storage.getItem(PREFS_KEY)).toBeNull();
  });

  it('Covers C-AE6. survives resetting the guides', () => {
    const storage = new FakeStorage();
    const codex = createCodexStore(() => asStorage(storage));
    const prefs = createPrefsStore(() => asStorage(storage));
    codex.unlock({ seenCards: ['card-a'], seenBosses: ['hunter'] });
    prefs.save({ seenGuides: ['move', 'upgrade'] });
    prefs.resetSeenGuides();
    expect(prefs.load().seenGuides).toEqual([]);
    expect(codex.load()).toEqual({ seenCards: ['card-a'], seenBosses: ['hunter'] });
  });

  it('Covers C-AE6. unions memory with what another session wrote', () => {
    const storage = new FakeStorage();
    const first = createCodexStore(() => asStorage(storage));
    first.unlock({ seenCards: ['card-a'] });
    const second = createCodexStore(() => asStorage(storage));
    second.unlock({ seenCards: ['card-b'], seenBosses: ['prism'] });
    expect(first.load()).toEqual({ seenCards: ['card-a', 'card-b'], seenBosses: ['prism'] });
  });

  it('Covers C-AE6. keeps this session in memory without storage or after read and write errors', () => {
    const none = createCodexStore(() => undefined);
    none.unlock({ seenCards: ['card-a'] });
    expect(none.load().seenCards).toEqual(['card-a']);

    const denied = createCodexStore(() => { throw new Error('denied'); });
    denied.unlock({ seenCards: ['card-b'] });
    expect(denied.load().seenCards).toEqual(['card-b']);

    const blocked = createCodexStore(() => ({
      getItem: () => null,
      setItem: () => { throw new Error('quota'); },
    }) as unknown as Storage);
    blocked.unlock({ seenCards: ['card-c'] });
    expect(blocked.load().seenCards).toEqual(['card-c']);
  });

  it('Covers C-AE6. treats damaged JSON as an empty collection', () => {
    const storage = new FakeStorage();
    storage.setItem(CODEX_KEY, '{not json');
    const codex = createCodexStore(() => asStorage(storage));
    expect(codex.load()).toEqual({ seenCards: [], seenBosses: [] });
    codex.unlock({ seenCards: ['card-a'] });
    expect(codex.load().seenCards).toEqual(['card-a']);
  });

  it('Covers C-AE6. writes only when an id is new', () => {
    const storage = new FakeStorage();
    const codex = createCodexStore(() => asStorage(storage));
    codex.unlock({ seenCards: ['card-a'] });
    expect(storage.writes).toBe(1);
    codex.unlock({ seenCards: ['card-a'] });
    expect(storage.writes).toBe(1);
    codex.unlock({ seenCards: ['card-a', 'card-b'] });
    expect(storage.writes).toBe(2);
  });

  it('Covers C-AE6. returns copies so callers cannot mutate the stored state', () => {
    const codex = createCodexStore(() => undefined);
    codex.unlock({ seenCards: ['card-a'] });
    codex.load().seenCards.push('card-x');
    expect(codex.load().seenCards).toEqual(['card-a']);
  });
});
