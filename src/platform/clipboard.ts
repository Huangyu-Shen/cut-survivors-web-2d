// The clipboard write used by "一键复制战报" (plan U10/KTD10). Kept in the
// platform so the browser API stays out of the app and the tests can inject a
// stub that refuses.

/** The slice of the Clipboard API `copyText` needs. */
export interface ClipboardLike {
  writeText(text: string): Promise<void>;
}

/**
 * Writes `text` to the clipboard and resolves true on success, false on any
 * refusal. It never rejects: a missing API, a throwing getter and a rejected
 * write all return false so the caller can show the manual-copy fallback.
 *
 * `writeText` is called synchronously, inside the click that asked for it, so
 * browsers keep the user activation the write needs.
 */
export function copyText(text: string, getClipboard: () => ClipboardLike | undefined | null): Promise<boolean> {
  try {
    const board = getClipboard();
    if (!board || typeof board.writeText !== 'function') return Promise.resolve(false);
    const writing = board.writeText(text);
    return Promise.resolve(writing).then(() => true, () => false);
  } catch {
    return Promise.resolve(false);
  }
}
