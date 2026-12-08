// Slices a long list into readable pages; shared by the damage panel and the
// codex (plan KTD9/KTD12). Pure so the page maths is unit-testable without a DOM.

/** One page of a list: its slice, the clamped page index and the page count. */
export interface Page<T> {
  items: T[];
  /** Zero-based page index after clamping. */
  page: number;
  /** Total pages; an empty list still counts as one empty page. */
  pages: number;
}

/**
 * Slices `items` into a page of `perPage` and clamps the requested page into the
 * real range, so callers can keep their page counter without re-validating it.
 */
export function paginate<T>(items: readonly T[], perPage: number, page: number): Page<T> {
  const size = Math.max(1, Math.floor(perPage));
  const pages = Math.max(1, Math.ceil(items.length / size));
  const at = Math.min(Math.max(0, Math.floor(page)), pages - 1);
  return { items: items.slice(at * size, (at + 1) * size), page: at, pages };
}
