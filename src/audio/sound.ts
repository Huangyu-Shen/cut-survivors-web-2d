// Sound: started on the first gesture, scheduled on the audio clock.

/** The game's sound output. */
export interface Sound {
  /** Starts or resumes audio; call from a user gesture. */
  unlock(): void;
  toggleMute(): void;
  /** A short fading tone. Silent before unlock() and while muted. */
  tone(freq: number, dur: number, type?: OscillatorType, vol?: number): void;
}

/**
 * @param volume master volume, 0 to 1
 * @param context makes the AudioContext, on the first unlock()
 *
 * @example
 * const sound = createSound(0.5, () => new AudioContext());
 * sound.unlock();
 * sound.tone(440, 0.1);
 */
export function createSound(volume: number, context: () => AudioContext): Sound {
  let audio: { ac: AudioContext; out: GainNode } | null = null, muted = false;
  return {
    unlock() {
      if (!audio) {
        const ac = context();
        const out = ac.createGain(); out.gain.value = muted ? 0 : volume;
        out.connect(ac.destination); audio = { ac, out };
      }
      if (audio.ac.state === 'suspended') void audio.ac.resume();
    },
    toggleMute() {
      muted = !muted;
      if (audio) audio.out.gain.value = muted ? 0 : volume;
    },
    tone(freq, dur, type = 'square', vol = 0.3) {
      if (!audio || muted) return;
      const t = audio.ac.currentTime, o = audio.ac.createOscillator(), g = audio.ac.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(audio.out); o.start(t); o.stop(t + dur);
    },
  };
}
