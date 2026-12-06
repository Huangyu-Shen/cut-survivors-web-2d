import { describe, expect, it } from 'vitest';
import { createKeyboard } from '../../../src/platform';

/** A small event target; jsdom is not part of the unit-test environment. */
function setup(): { key: ReturnType<typeof createKeyboard>; events: Map<string, (event: KeyboardEvent) => void> } {
  const events = new Map<string, (event: KeyboardEvent) => void>();
  const target = {
    addEventListener(type: string, run: (event: KeyboardEvent) => void) { events.set(type, run); },
  } as unknown as Window;
  return { key: createKeyboard(() => {}, target), events };
}

/** A cancelable key event; Node's unit environment has no KeyboardEvent. */
function keyEvent(code: string, tagName: string | null = null): KeyboardEvent {
  let prevented = false;
  const target = tagName === null ? null : {
    closest: (selector: string) => selector.includes(tagName.toLowerCase()) ? {} : null,
  };
  return {
    code,
    target,
    repeat: false,
    preventDefault() { prevented = true; },
    get defaultPrevented() { return prevented; },
  } as unknown as KeyboardEvent;
}

describe('createKeyboard', () => {
  it('keeps Space default activation when a focused button owns it', () => {
    const { events } = setup();
    const event = keyEvent('Space', 'BUTTON');
    events.get('keydown')?.(event);
    expect(event.defaultPrevented).toBe(false);
  });

  it('prevents page scrolling for Space and arrows on the game surface', () => {
    const { events } = setup();
    const space = keyEvent('Space'), right = keyEvent('ArrowRight');
    events.get('keydown')?.(space);
    events.get('keydown')?.(right);
    expect(space.defaultPrevented).toBe(true);
    expect(right.defaultPrevented).toBe(true);
  });

  it('still records game keys while a button is focused', () => {
    const { key, events } = setup();
    events.get('keydown')?.(keyEvent('KeyP', 'BUTTON'));
    expect(key.pressed('KeyP')).toBe(true);
    key.endStep();
    expect(key.pressed('KeyP')).toBe(false);
  });
});
