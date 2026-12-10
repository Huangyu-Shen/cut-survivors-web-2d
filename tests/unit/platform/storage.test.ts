import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFS, PREFS_KEY, createPrefsStore } from '../../../src/platform';

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    clear: () => data.clear(),
    getItem: k => data.get(k) ?? null,
    key: i => [...data.keys()][i] ?? null,
    removeItem: k => { data.delete(k); },
    setItem: (k, v) => { data.set(k, v); },
  };
}

function throwing(name: string, on: 'get' | 'set' | 'access'): () => Storage | undefined {
  const fail = (): never => { throw new DOMException('blocked', name); };
  if (on === 'access') return fail;
  const base = memoryStorage();
  return () => ({ ...base, getItem: on === 'get' ? fail : base.getItem, setItem: on === 'set' ? fail : base.setItem, key: base.key, removeItem: base.removeItem, clear: base.clear, length: 0 }) as Storage;
}

describe('prefs storage', () => {
  it('round-trips prefs and seen guides across stores', () => {
    const storage = memoryStorage();
    createPrefsStore(() => storage).save({ volume: 0.3, muted: true, holdMove: false, screenShake: false, damageNumbers: false, damagePanel: 'values', panelOpacity: 0.8, perfMonitor: true, seenGuides: ['move', 'cut'] });
    expect(createPrefsStore(() => storage).load()).toEqual({ volume: 0.3, muted: true, holdMove: false, screenShake: false, damageNumbers: false, damagePanel: 'values', panelOpacity: 0.8, perfMonitor: true, seenGuides: ['move', 'cut'] });
  });

  it('falls back to the defaults for a panel style or opacity it cannot read', () => {
    const storage = memoryStorage();
    storage.setItem(PREFS_KEY, JSON.stringify({ damagePanel: 'huge', panelOpacity: 'x', perfMonitor: 'yes' }));
    expect(createPrefsStore(() => storage).load()).toMatchObject({ damagePanel: 'icons', panelOpacity: 0.5, perfMonitor: false });
  });

  it('uses the defaults for what was never stored', () => {
    const store = createPrefsStore(memoryStorage);
    expect(store.load({ ...DEFAULT_PREFS, volume: 0.4 }).volume).toBe(0.4);
  });

  it('resets only the seen guides', () => {
    const storage = memoryStorage();
    const store = createPrefsStore(() => storage);
    store.save({ muted: true, seenGuides: ['a'] });
    expect(store.resetSeenGuides()).toMatchObject({ muted: true, seenGuides: [] });
    expect(createPrefsStore(() => storage).load().seenGuides).toEqual([]);
  });

  it('ignores corrupt or mistyped stored data', () => {
    const storage = memoryStorage();
    storage.setItem(PREFS_KEY, '{nope');
    expect(createPrefsStore(() => storage).load()).toEqual(DEFAULT_PREFS);
    storage.setItem(PREFS_KEY, JSON.stringify({ volume: 9, muted: 'yes', seenGuides: ['x', 3, 'x'] }));
    expect(createPrefsStore(() => storage).load()).toEqual({ ...DEFAULT_PREFS, volume: 1, seenGuides: ['x'] });
  });

  for (const name of ['SecurityError', 'QuotaExceededError']) {
    for (const on of ['access', 'get', 'set'] as const) {
      it(`keeps prefs in memory when ${name} is thrown on ${on}`, () => {
        const store = createPrefsStore(throwing(name, on));
        expect(() => store.load()).not.toThrow();
        expect(store.save({ muted: true, seenGuides: ['g'] })).toMatchObject({ muted: true, seenGuides: ['g'] });
        expect(store.load()).toMatchObject({ muted: true, seenGuides: ['g'] });
        expect(store.resetSeenGuides().seenGuides).toEqual([]);
      });
    }
  }

  it('copes with no storage at all', () => {
    const store = createPrefsStore(() => undefined);
    expect(store.save({ volume: 0.2 }).volume).toBe(0.2);
  });
});
