/**
 * Create input state tracking keyboard keys, pointer state, and last non-zero heading.
 */
export function createInputState() {
  return {
    keys: Object.create(null),
    mouseDown: false,
    mouseLogicalX: 0,
    mouseLogicalY: 0,
    lastMoveDir: { x: 1, y: 0 },
  };
}

/**
 * Map DOM client pointer coordinates through canvas bounding rect to logical viewport center coordinates.
 */
export function screenToLogicalCenter(clientX, clientY, rect, viewWidth = 1600, viewHeight = 900) {
  if (!rect || rect.width <= 0 || rect.height <= 0) {
    return { x: 0, y: 0 };
  }
  const normX = (clientX - rect.left) / rect.width;
  const normY = (clientY - rect.top) / rect.height;
  return {
    x: (normX - 0.5) * viewWidth,
    y: (normY - 0.5) * viewHeight,
  };
}

/**
 * Compute normalized movement vector; keyboard always overrides held left-click movement.
 */
export function computeMoveVector(input, { holdMouseMove = true, mouseDeadzonePx = 20, pauseManager = null } = {}) {
  let kx = 0;
  let ky = 0;
  if (input.keys.KeyA || input.keys.ArrowLeft) kx -= 1;
  if (input.keys.KeyD || input.keys.ArrowRight) kx += 1;
  if (input.keys.KeyW || input.keys.ArrowUp) ky -= 1;
  if (input.keys.KeyS || input.keys.ArrowDown) ky += 1;

  if (kx !== 0 || ky !== 0) {
    const len = Math.hypot(kx, ky);
    const vec = { x: kx / len, y: ky / len };
    input.lastMoveDir = vec;
    return vec;
  }

  if (!holdMouseMove || !input.mouseDown) {
    return { x: 0, y: 0 };
  }
  if (pauseManager && (pauseManager.isPaused() || pauseManager.requiresMouseRelease)) {
    return { x: 0, y: 0 };
  }

  const dist = Math.hypot(input.mouseLogicalX, input.mouseLogicalY);
  if (dist < mouseDeadzonePx || dist <= 0) {
    return { x: 0, y: 0 };
  }
  const vec = { x: input.mouseLogicalX / dist, y: input.mouseLogicalY / dist };
  input.lastMoveDir = vec;
  return vec;
}
