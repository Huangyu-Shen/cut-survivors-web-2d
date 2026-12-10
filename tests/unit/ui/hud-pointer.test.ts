// The merchant's edge-arrow visibility (Area F U5/KTD6): a target inside the
// screen around the hero speaks for itself and earns no arrow.
import { describe, expect, it } from 'vitest';
import { wantsPointer } from '../../../src/ui/screens/hud';
import { merchantPointerText } from '../../../src/app/hud-view';

describe('wantsPointer', () => {
  it('Covers F-AE5. hides the arrow for a target inside the screen around the hero', () => {
    expect(wantsPointer({ x: 799, y: 449 }, { x: 0, y: 0 })).toBe(false);
    expect(wantsPointer({ x: 800, y: 450 }, { x: 0, y: 0 })).toBe(false); // the edge itself counts as in view
    expect(wantsPointer({ x: 300, y: 20 }, { x: 200, y: 0 })).toBe(false);
  });

  it('Covers F-AE5. shows the arrow once the target leaves the screen on either axis', () => {
    expect(wantsPointer({ x: 801, y: 0 }, { x: 0, y: 0 })).toBe(true);
    expect(wantsPointer({ x: 0, y: 451 }, { x: 0, y: 0 })).toBe(true);
    expect(wantsPointer({ x: -900, y: -500 }, { x: 0, y: 0 })).toBe(true);
  });
});

describe('merchantPointerText (P2-1)', () => {
  it('the walk-in says 赶来中 — never a dead 00:00 countdown', () => {
    expect(merchantPointerText('arriving', 0)).toBe('商人赶来中');
    expect(merchantPointerText('arriving', 0)).not.toContain('00:00');
  });

  it('a stalling merchant keeps his countdown on the arrow', () => {
    expect(merchantPointerText('present', 45)).toBe('商人 00:45');
    expect(merchantPointerText('present', 0)).toBe('商人 00:00');
  });
});
