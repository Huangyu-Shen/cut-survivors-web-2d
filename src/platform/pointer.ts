// Hold the left mouse button to walk toward the cursor. Keyboard always wins,
// matching the old demo's input rule. Coordinates are mapped to the 1600×900
// logical stage; no aiming or clicking gameplay is added here.

/** The subset of keyboard state movement needs. */
export interface HeldKeys {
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
  let down = false, x = 0, y = 0;

  function place(event: PointerEvent): void {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) { x = y = 0; return; }
    x = ((event.clientX - rect.left) / rect.width - 0.5) * width;
    y = ((event.clientY - rect.top) / rect.height - 0.5) * height;
  }

  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    event.preventDefault(); // touch scrolling and text selection
    if (!enabled()) return;
    down = true;
    place(event);
  });
  window.addEventListener('pointermove', event => { if (down) place(event); });
  window.addEventListener('pointerup', () => { down = false; x = y = 0; });
  window.addEventListener('pointercancel', () => { down = false; x = y = 0; });
  window.addEventListener('blur', () => { down = false; x = y = 0; });

  return {
    release() { down = false; x = y = 0; },
    input(keys) {
      const right = keys.held('ArrowRight') || keys.held('KeyD') ? 1 : 0;
      const left = keys.held('ArrowLeft') || keys.held('KeyA') ? 1 : 0;
      const downKey = keys.held('ArrowDown') || keys.held('KeyS') ? 1 : 0;
      const up = keys.held('ArrowUp') || keys.held('KeyW') ? 1 : 0;
      let dx = right - left, dy = downKey - up;
      if (dx !== 0 || dy !== 0) {
        const length = Math.hypot(dx, dy);
        return { x: dx / length, y: dy / length };
      }
      if (!down || !enabled() || Math.hypot(x, y) <= deadzone) return { x: 0, y: 0 };
      const length = Math.hypot(x, y);
      dx = x / length; dy = y / length;
      return { x: dx, y: dy };
    },
  };
}
