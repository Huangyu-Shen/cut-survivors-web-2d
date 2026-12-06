import { describe, expect, it, vi } from 'vitest';
import { createPointerMove, type Keyboard } from '../../../src/platform';

/** A controllable pointer and the element coordinates the mapper receives. */
function setup(holdMove = true): {
  emit: (at: string, event: Partial<PointerEvent>) => void;
  input: ReturnType<typeof createPointerMove>;
  setEnabled: (on: boolean) => void;
} {
  const listeners = new Map<string, (event: Event) => void>();
  const canvas = {
    getBoundingClientRect: () => ({ left: 100, top: 50, width: 800, height: 450 }),
    addEventListener(type: string, run: (event: Event) => void) { listeners.set(`canvas:${type}`, run); },
    setPointerCapture() {},
    releasePointerCapture() {},
  } as unknown as HTMLCanvasElement;
  const window = {
    addEventListener(type: string, run: (event: Event) => void) { listeners.set(`window:${type}`, run); },
  } as unknown as Window;
  let sheetsClosed = true;
  const input = createPointerMove({ canvas, window, enabled: () => holdMove && sheetsClosed });
  return {
    input,
    setEnabled(on) { sheetsClosed = on; },
    emit(at, event) { listeners.get(at)?.(event as Event); },
  };
}

const noKeys: Pick<Keyboard, 'held'> = { held: () => false };

describe('createPointerMove', () => {
  it('moves toward the cursor while the left button is held, with a dead zone', () => {
    const { emit, input } = setup();
    expect(input.input(noKeys)).toEqual({ x: 0, y: 0 });
    emit('canvas:pointerdown', { pointerId: 1, button: 0, clientX: 500, clientY: 275, preventDefault() {} });
    expect(input.input(noKeys)).toEqual({ x: 0, y: 0 });
    emit('window:pointermove', { pointerId: 1, clientX: 700, clientY: 275 });
    expect(input.input(noKeys).x).toBeCloseTo(1, 10);
    expect(input.input(noKeys).y).toBeCloseTo(0, 10);
    emit('window:pointerup', { pointerId: 1, button: 0 });
    expect(input.input(noKeys)).toEqual({ x: 0, y: 0 });
  });

  it('does not move when hold-to-move is disabled or a sheet is open', () => {
    const off = setup(false);
    off.emit('canvas:pointerdown', { button: 0, clientX: 700, clientY: 275, preventDefault() {} });
    expect(off.input.input(noKeys)).toEqual({ x: 0, y: 0 });

    const sheet = setup();
    sheet.setEnabled(false);
    sheet.emit('canvas:pointerdown', { button: 0, clientX: 700, clientY: 275, preventDefault() {} });
    expect(sheet.input.input(noKeys)).toEqual({ x: 0, y: 0 });
  });

  it('lets keyboard movement win over the pointer and clears on blur', () => {
    const { emit, input } = setup();
    emit('canvas:pointerdown', { pointerId: 1, button: 0, clientX: 700, clientY: 275, preventDefault() {} });
    const keys: Pick<Keyboard, 'held'> = { held: code => code === 'ArrowLeft' || code === 'KeyA' };
    expect(input.input(keys)).toEqual({ x: -1, y: 0 });
    emit('window:blur', {});
    expect(input.input(noKeys)).toEqual({ x: 0, y: 0 });
  });

  it('treats opposing held keys as zero instead of falling through to the pointer', () => {
    const { emit, input } = setup();
    emit('canvas:pointerdown', { pointerId: 1, button: 0, clientX: 700, clientY: 275, preventDefault() {} });
    const both: Pick<Keyboard, 'held'> = { held: code => code === 'ArrowLeft' || code === 'ArrowRight' };
    expect(input.input(both)).toEqual({ x: 0, y: 0 });
  });

  it('ignores a different button or pointer releasing while the left pointer is held', () => {
    const { emit, input } = setup();
    emit('canvas:pointerdown', { pointerId: 1, button: 0, clientX: 700, clientY: 275, preventDefault() {} });
    emit('window:pointerup', { pointerId: 2, button: 2 });
    expect(input.input(noKeys).x).toBeCloseTo(1, 10);
    // A mouse reports the same pointerId for every button; button matters too.
    emit('window:pointerup', { pointerId: 1, button: 2 });
    expect(input.input(noKeys).x).toBeCloseTo(1, 10);
    emit('window:pointerup', { pointerId: 1, button: 0 });
    expect(input.input(noKeys)).toEqual({ x: 0, y: 0 });
  });

  it('moves only beyond the 20-logical-pixel dead zone', () => {
    const { emit, input } = setup();
    emit('canvas:pointerdown', { pointerId: 1, button: 0, clientX: 500, clientY: 275, preventDefault() {} });
    // 800×450 CSS pixels maps to 1600×900: 8 CSS px = 16 logical px.
    emit('window:pointermove', { pointerId: 1, clientX: 508, clientY: 275 });
    expect(input.input(noKeys)).toEqual({ x: 0, y: 0 });
    emit('window:pointermove', { pointerId: 1, clientX: 512, clientY: 275 });
    expect(input.input(noKeys).x).toBeCloseTo(1, 10);
    // A diagonal pointer is normalized too.
    emit('window:pointermove', { pointerId: 1, clientX: 700, clientY: 475 });
    const diagonal = input.input(noKeys);
    expect(diagonal.x).toBeCloseTo(Math.SQRT1_2, 10);
    expect(diagonal.y).toBeCloseTo(Math.SQRT1_2, 10);
  });

  it('ignores non-left buttons and prevents canvas scrolling', () => {
    const { emit } = setup();
    const preventDefault = vi.fn();
    emit('canvas:pointerdown', { button: 2, clientX: 700, clientY: 275, preventDefault });
    expect(preventDefault).not.toHaveBeenCalled();
    emit('canvas:pointerdown', { button: 0, clientX: 700, clientY: 275, preventDefault });
    expect(preventDefault).toHaveBeenCalledOnce();
  });
});
