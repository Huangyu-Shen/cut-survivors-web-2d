const CATEGORY_SPECS = {
  shoot: { cdMs: 75, freqStart: 560, freqEnd: 320, dur: 0.06, type: 'triangle', gain: 0.08 },
  hit: { cdMs: 55, freqStart: 220, freqEnd: 110, dur: 0.05, type: 'square', gain: 0.06 },
  pickup: { cdMs: 45, freqStart: 780, freqEnd: 1120, dur: 0.07, type: 'sine', gain: 0.08 },
  levelup: { cdMs: 110, freqStart: 520, freqEnd: 1040, dur: 0.18, type: 'triangle', gain: 0.14 },
  cut: { cdMs: 120, freqStart: 1200, freqEnd: 260, dur: 0.22, type: 'sawtooth', gain: 0.16 },
  merchant: { cdMs: 90, freqStart: 660, freqEnd: 880, dur: 0.1, type: 'sine', gain: 0.1 },
  boss_warn: { cdMs: 120, freqStart: 190, freqEnd: 140, dur: 0.16, type: 'sawtooth', gain: 0.14 },
  hurt: { cdMs: 120, freqStart: 160, freqEnd: 70, dur: 0.14, type: 'sawtooth', gain: 0.16 },
  win: { cdMs: 120, freqStart: 523, freqEnd: 1046, dur: 0.3, type: 'triangle', gain: 0.18 },
  lose: { cdMs: 120, freqStart: 300, freqEnd: 95, dur: 0.35, type: 'sawtooth', gain: 0.16 },
};

/**
 * Create a lazy-initialized, category-throttled Web Audio API procedural sound engine.
 */
export function createSfxEngine({ createContext = null, nowMs = () => Date.now() } = {}) {
  let ctx = null;
  let volume = 0.7;
  let muted = false;
  const lastPlayedAt = new Map();

  function ensureContext() {
    if (ctx) return ctx;
    if (typeof createContext === 'function') {
      ctx = createContext();
      return ctx;
    }
    const AudioCtor =
      typeof globalThis !== 'undefined' && (globalThis.AudioContext || globalThis.webkitAudioContext);
    if (!AudioCtor) return null;
    try {
      ctx = new AudioCtor();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  return {
    setVolume(v) {
      volume = Math.max(0, Math.min(1, Number(v) || 0));
    },
    getVolume() {
      return volume;
    },
    setMuted(m) {
      muted = Boolean(m);
    },
    isMuted() {
      return muted;
    },
    unlock() {
      const c = ensureContext();
      if (c && c.state === 'suspended' && typeof c.resume === 'function') {
        try {
          const p = c.resume();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch {
          // noop
        }
      }
    },
    play(category) {
      if (muted || volume <= 0) return false;
      const spec = CATEGORY_SPECS[category];
      if (!spec) return false;

      const tMs = nowMs();
      const prev = lastPlayedAt.get(category) ?? -Infinity;
      if (tMs - prev < spec.cdMs) return false;
      lastPlayedAt.set(category, tMs);

      const c = ensureContext();
      if (!c) return false;

      try {
        const osc = c.createOscillator();
        const gainNode = c.createGain();
        const now = c.currentTime || 0;
        osc.type = spec.type;
        osc.frequency.setValueAtTime(spec.freqStart, now);
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, spec.freqEnd), now + spec.dur);

        const peak = Math.max(0.001, spec.gain * volume);
        gainNode.gain.setValueAtTime(peak, now);
        gainNode.gain.exponentialRampToValueAtTime(0.001, now + spec.dur);

        osc.connect(gainNode);
        gainNode.connect(c.destination);
        osc.start(now);
        osc.stop(now + spec.dur + 0.01);
        return true;
      } catch {
        return false;
      }
    },
  };
}
