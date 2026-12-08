// Plan U8/KTD9: paging maths shared by the damage panel and the codex.
import { describe, expect, it } from 'vitest';
import { paginate } from '../../../src/ui/screens/paging';

const items = Array.from({ length: 10 }, (_, i) => i);

describe('paginate (U8/KTD9)', () => {
  it('slices one page and reports the page count', () => {
    expect(paginate(items, 4, 0)).toEqual({ items: [0, 1, 2, 3], page: 0, pages: 3 });
    expect(paginate(items, 4, 1).items).toEqual([4, 5, 6, 7]);
    expect(paginate(items, 4, 2).items).toEqual([8, 9]);
  });

  it('clamps a page beyond the range and a negative page', () => {
    expect(paginate(items, 4, 9)).toMatchObject({ page: 2, items: [8, 9] });
    expect(paginate(items, 4, -3)).toMatchObject({ page: 0, items: [0, 1, 2, 3] });
  });

  it('treats an empty list as one empty page and floors the page size at one', () => {
    expect(paginate([], 4, 2)).toEqual({ items: [], page: 0, pages: 1 });
    expect(paginate(items, 0, 3)).toEqual({ items: [3], page: 3, pages: 10 });
  });
});
