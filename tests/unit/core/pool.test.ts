import { describe, expect, it } from 'vitest';
import { makePool } from '../../../src/core';

/** The slots in use, in the order a loop over the pool sees them. */
function used(pool: ReturnType<typeof makePool>): number[] {
  const found: number[] = [];
  for (let i = 0; i < pool.end; i++) if (pool.alive[i]) found.push(i);
  return found;
}

describe('makePool', () => {
  it('says there is no slot left once the pool is full', () => {
    const pool = makePool(2);
    expect([pool.take(), pool.take(), pool.take()]).toEqual([0, 1, -1]);
    expect(pool.count).toBe(2);
  });

  it('hands a freed slot out again and loops over living slots only', () => {
    const pool = makePool(4);
    pool.take(); pool.take(); pool.take();
    pool.free(1);
    expect(used(pool)).toEqual([0, 2]);
    expect(pool.count).toBe(2);
    expect(pool.take()).toBe(1);
    expect(used(pool)).toEqual([0, 1, 2]);
  });

  it('ignores freeing a slot that is already free', () => {
    const pool = makePool(2);
    pool.take();
    pool.free(0); pool.free(0);
    expect(pool.count).toBe(0);
    expect([pool.take(), pool.take(), pool.take()]).toEqual([0, 1, -1]);
  });

  it('is empty again after clear', () => {
    const pool = makePool(2);
    pool.take(); pool.take();
    pool.clear();
    expect(pool.count).toBe(0);
    expect(used(pool)).toEqual([]);
    expect(pool.take()).toBe(0);
  });
});
