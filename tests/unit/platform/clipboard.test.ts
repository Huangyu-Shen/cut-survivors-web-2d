// Plan U10/KTD10: the clipboard write never throws and reports refusal instead,
// so the caller can fall back to the manual copy field.
import { describe, expect, it, vi } from 'vitest';
import { copyText } from '../../../src/platform/clipboard';

describe('copyText (U10/KTD10)', () => {
  it('writes synchronously inside the click and resolves true', async () => {
    let wrote: string | null = null;
    const result = copyText('战报', () => ({ writeText: text => { wrote = text; return Promise.resolve(); } }));
    // The write is issued before the promise is awaited, keeping the user activation.
    expect(wrote).toBe('战报');
    await expect(result).resolves.toBe(true);
  });

  it('reports a refused write instead of rejecting', async () => {
    const denied = { writeText: vi.fn(() => Promise.reject(new DOMException('denied', 'NotAllowedError'))) };
    await expect(copyText('战报', () => denied)).resolves.toBe(false);
    expect(denied.writeText).toHaveBeenCalledOnce();
  });

  it('reports a missing API, a throwing getter and a throwing write', async () => {
    await expect(copyText('x', () => null)).resolves.toBe(false);
    await expect(copyText('x', () => undefined)).resolves.toBe(false);
    await expect(copyText('x', () => { throw new Error('insecure context'); })).resolves.toBe(false);
    await expect(copyText('x', () => ({ writeText: () => { throw new DOMException('denied', 'NotAllowedError'); } }))).resolves.toBe(false);
  });

  it('treats a non-function writeText as unavailable rather than calling it', async () => {
    const board = { writeText: 7 } as unknown as { writeText(text: string): Promise<void> };
    await expect(copyText('x', () => board)).resolves.toBe(false);
  });
});
