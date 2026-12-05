/**
 * Reference-counted orthogonal pause manager with post-pause mouse release guard.
 */
export function createPauseManager({ isMouseDown = null } = {}) {
  const reasons = new Set();
  const checkHeld = () => (typeof isMouseDown === 'function' ? Boolean(isMouseDown()) : false);
  const mgr = {
    reasons,
    requiresMouseRelease: false,
    mouseHeldBeforeOrDuringPause: false,
    add(reason) {
      if (!reason) return;
      if (checkHeld()) {
        mgr.mouseHeldBeforeOrDuringPause = true;
      }
      reasons.add(reason);
    },
    remove(reason) {
      if (checkHeld()) {
        mgr.mouseHeldBeforeOrDuringPause = true;
      }
      const had = reasons.delete(reason);
      if (had && reasons.size === 0 && mgr.mouseHeldBeforeOrDuringPause) {
        mgr.requiresMouseRelease = true;
      }
    },
    clearAll() {
      if (checkHeld()) {
        mgr.mouseHeldBeforeOrDuringPause = true;
      }
      if (reasons.size > 0 && mgr.mouseHeldBeforeOrDuringPause) {
        mgr.requiresMouseRelease = true;
      }
      reasons.clear();
    },
    has(reason) {
      return reasons.has(reason);
    },
    isPaused() {
      return reasons.size > 0;
    },
    notifyMouseDown() {
      mgr.mouseHeldBeforeOrDuringPause = true;
    },
    notifyMouseReleased() {
      mgr.mouseHeldBeforeOrDuringPause = false;
      mgr.requiresMouseRelease = false;
    },
  };
  return mgr;
}
