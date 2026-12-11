// Plan 0.1.6 U2: the recent runs survive a reload, stay bounded and never throw.
import { describe, expect, it } from 'vitest';
import { createRunStore, type StoredRun } from '../../../src/platform/run-store';

const run = (id: string, finished = true): StoredRun => ({ id, startedAt: 'now', label: 'x', finished, text: `file ${id}` });

function memoryStorage(limit = Infinity): Storage {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (value.length > limit) throw new Error('full');
      items.set(key, value);
    },
  } as unknown as Storage;
}

describe('run store (0.1.6)', () => {
  it('keeps the newest few, and rewrites a run in place', () => {
    const storage = memoryStorage();
    const store = createRunStore(() => storage);
    for (const id of ['a', 'b', 'c']) store.put(run(id, false), 2);
    store.put(run('b'), 2);
    expect(createRunStore(() => storage).list()).toEqual([run('c', false), run('b')]);
  });

  it('keeps fewer runs when the store is full, and memory when it is blocked', () => {
    const storage = memoryStorage(100);
    const small = createRunStore(() => storage);
    small.put(run('a'), 5);
    small.put(run('b'), 5);
    expect(createRunStore(() => storage).list().map(r => r.id)).toEqual(['b']);
    const blocked = createRunStore(() => { throw new Error('denied'); });
    blocked.put(run('a'), 5);
    expect(blocked.list()).toEqual([run('a')]);
  });
});
