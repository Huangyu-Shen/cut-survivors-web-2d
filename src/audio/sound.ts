// Sound: the AudioContext gate. It is made on the first gesture and every
// failure (no WebAudio, a refused context, a locked one) degrades to silence.

/** Owns the lazily created AudioContext. */
export interface Sound {
  /** Makes or resumes the context; call from a user gesture. Never throws. */
  unlock(): void;
  /** The context once unlock() has made one, else null. */
  context(): AudioContext | null;
}

/**
 * @param make creates the AudioContext, on the first unlock()
 *
 * @example
 * const sound = createSound(() => new AudioContext());
 * sound.unlock();
 * sound.context()?.currentTime;
 */
export function createSound(make: () => AudioContext): Sound {
  let ac: AudioContext | null = null;
  let failed = false;
  return {
    unlock() {
      if (!ac && !failed) {
        try { ac = make(); } catch { failed = true; }
      }
      if (ac && ac.state === 'suspended') {
        try { void ac.resume()?.catch(() => {}); } catch { /* stays locked */ }
      }
    },
    context: () => ac,
  };
}
