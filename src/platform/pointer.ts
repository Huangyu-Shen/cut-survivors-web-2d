// Hold the left mouse button to walk toward the cursor. Keyboard always wins,
// matching the old demo's input rule. Coordinates are mapped to the 1600×900
// logical stage; no aiming or clicking gameplay is added here.

/** The subset of keyboard state movement needs. */
export interface HeldKeys {
  /** True while the named key is currently held. */
  held(code: string): boolean;
}

/** A normalized movement vector. */
export interface MovementVector { x: number; y: number }

/** Browser dependencies, injectable in unit tests. */
export interface PointerOptions {
  canvas: HTMLCanvasElement;
  window: Window;
  /** False while the setting is off or a modal owns the screen. */
  enabled(): boolean;
  /** Logical viewport width; the battle stage is fixed at 1600×900. */
  width?: number;
  height?: number;
  /** Distance from the hero before movement starts, in logical pixels. */
  deadzone?: number;
}

/** Reads keyboard and pointer as one movement request. */
export interface PointerMove {
  /** Returns the normalized keyboard vector, or the held-pointer vector when no movement key is down. */
  input(keys: HeldKeys): MovementVector;
  /** Lets opening a sheet release a held walk immediately. */
  release(): void;
}

/**
 * Installs pointer listeners and returns the current input. Listeners live for
 * the page's lifetime, as the game app itself does.
 */
export function createPointerMove(options: PointerOptions): PointerMove {
  const { canvas, window, enabled } = options;
  const width = options.width ?? 1600, height = options.height ?? 900, deadzone = options.deadzone ?? 20;
  let pointerId: number | null = null, x = 0, y = 0;

  function clear(id?: number, button?: number): void {
    if (button !== undefined && button !== 0) return;
    if (id !== undefined && pointerId !== null && id !== pointerId) return;
    if (pointerId !== null && canvas.hasPointerCapture?.(pointerId)) canvas.releasePointerCapture(pointerId);
    pointerId = null;
    x = y = 0;
  }

  function place(event: PointerEvent): void {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) { x = y = 0; return; }
    x = ((event.clientX - rect.left) / rect.width - 0.5) * width;
    y = ((event.clientY - rect.top) / rect.height - 0.5) * height;
  }

  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || pointerId !== null) return;
    event.preventDefault(); // touch scrolling and text selection
    if (!enabled()) return;
    pointerId = event.pointerId;
    // Keep receiving the release if the cursor leaves the canvas/window.
    try { canvas.setPointerCapture(event.pointerId); } catch { /* synthetic pointers */ }
    place(event);
  });
  window.addEventListener('pointermove', event => { if (event.pointerId === pointerId) place(event); });
  window.addEventListener('pointerup', event => clear(event.pointerId, event.button));
  window.addEventListener('pointercancel', event => clear(event.pointerId));
  canvas.addEventListener('lostpointercapture', event => clear(event.pointerId));
  window.addEventListener('blur', () => clear());

  return {
    release() { clear(); },
    input(keys) {
      const right = keys.held('ArrowRight') || keys.held('KeyD') ? 1 : 0;
      const left = keys.held('ArrowLeft') || keys.held('KeyA') ? 1 : 0;
      const downKey = keys.held('ArrowDown') || keys.held('KeyS') ? 1 : 0;
      const up = keys.held('ArrowUp') || keys.held('KeyW') ? 1 : 0;
      let dx = right - left, dy = downKey - up;
      // Any movement key wins; opposing keys cancel to zero rather than
      // falling through to the pointer.
      if (right || left || downKey || up) {
        if (dx === 0 && dy === 0) return { x: 0, y: 0 };
        const length = Math.hypot(dx, dy);
        return { x: dx / length, y: dy / length };
      }
      if (pointerId === null || !enabled() || Math.hypot(x, y) <= deadzone) return { x: 0, y: 0 };
      const length = Math.hypot(x, y);
      dx = x / length; dy = y / length;
      return { x: dx, y: dy };
    },
  };
}
