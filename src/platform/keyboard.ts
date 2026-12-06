// Keys by position (event.code), OS key repeat ignored.

/** The keys as the game reads them, one fixed step at a time. */
export interface Keyboard {
  /** True while the key is down. */
  held(code: string): boolean;
  /** True for one step after the key goes down. */
  pressed(code: string): boolean;
  /** The key goes down for one step. */
  press(code: string): void;
  /** The key is held down, or let go. */
  hold(code: string, on: boolean): void;
  /** Forgets this step's presses; call once after each step. */
  endStep(): void;
}

/**
 * Listens to the page's keys, or an injected window target. onGesture runs on
 * every key and pointer release, which is where a browser lets sound start.
 *
 * @example
 * const keys = createKeyboard(() => sound.unlock());
 * if (keys.pressed('Enter')) start();
 * keys.endStep();
 */
export function createKeyboard(onGesture: () => void, target: Window = window): Keyboard {
  const down = new Set<string>(), hit = new Set<string>();
  target.addEventListener('keydown', e => {
    onGesture();
    if (!e.repeat) { down.add(e.code); hit.add(e.code); }
    const target = e.target as Element | null;
    const focused = target && typeof target.closest === 'function' ? target.closest('button, a, input, select, textarea') : null;
    // Let a focused DOM button activate with Space. Arrows still scroll nothing
    // because the game screen has no document scroll; Enter is left to the button.
    if ((e.code === 'Space' && !focused) || e.code.startsWith('Arrow')) e.preventDefault();
  });
  target.addEventListener('keyup', e => down.delete(e.code));
  target.addEventListener('pointerup', () => onGesture()); // a touch's pointerdown does not count as a gesture
  target.addEventListener('blur', () => down.clear());
  return {
    held: code => down.has(code),
    pressed: code => hit.has(code),
    press: code => { hit.add(code); },
    hold: (code, on) => { if (on) down.add(code); else down.delete(code); },
    endStep: () => hit.clear(),
  };
}
