// Ten procedural sound effects, one throttle window per category, and the map
// from game events to them. Port of demo/src/audio/sfx.mjs.
import { EVT_BLOCK, EVT_BOSS_DEATH, EVT_BOSS_PHASE, EVT_BOSS_WARN, EVT_BURST, EVT_CRIT, EVT_CUT, EVT_DEFEAT, EVT_DODGE, EVT_EXPLOSION, EVT_HAZARD_IMPACT, EVT_HERO_HURT, EVT_HIT, EVT_KILL, EVT_LEVEL_UP, EVT_MARK_BURST, EVT_MERCHANT_ARRIVE, EVT_PASTE, EVT_PICKUP, EVT_PULL, EVT_SHIELD_BREAK, EVT_SHOT, EVT_VICTORY, type GameEventId } from '../game';
import type { Sound } from './sound';

export const SFX_CATEGORIES = ['shoot', 'hit', 'pickup', 'levelup', 'cut', 'merchant', 'boss_warn', 'hurt', 'win', 'lose'] as const;
export type SfxCategory = (typeof SFX_CATEGORIES)[number];

interface SfxSpec { cdMs: number; freqStart: number; freqEnd: number; dur: number; type: OscillatorType; gain: number }

/** Waveform and throttle window (ms) of each category. */
export const SFX_SPECS: Record<SfxCategory, SfxSpec> = {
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
 * The sound of every game event. `satisfies` makes a new event ID without an
 * entry a type error, and the unit test checks it against ALL_GAME_EVENTS.
 */
export const EVENT_TO_SFX = {
  [EVT_HIT]: 'hit',
  [EVT_CRIT]: 'hit',
  [EVT_KILL]: 'hit',
  [EVT_BLOCK]: 'hit',
  [EVT_SHIELD_BREAK]: 'cut',
  [EVT_DODGE]: 'pickup',
  [EVT_HERO_HURT]: 'hurt',
  [EVT_PICKUP]: 'pickup',
  [EVT_LEVEL_UP]: 'levelup',
  [EVT_BOSS_WARN]: 'boss_warn',
  [EVT_HAZARD_IMPACT]: 'hit',
  [EVT_BOSS_PHASE]: 'boss_warn',
  [EVT_BOSS_DEATH]: 'win',
  [EVT_MERCHANT_ARRIVE]: 'merchant',
  [EVT_EXPLOSION]: 'hit',
  [EVT_SHOT]: 'shoot',
  [EVT_PULL]: 'boss_warn',
  [EVT_CUT]: 'cut',
  [EVT_VICTORY]: 'win',
  [EVT_DEFEAT]: 'lose',
  [EVT_BURST]: 'hit',
  [EVT_MARK_BURST]: 'hit',
  [EVT_PASTE]: 'pickup',
} as const satisfies Record<GameEventId, SfxCategory>;

/** The part of the sound output the game talks to. */
export interface Sfx {
  /** Plays one category unless muted, throttled or the audio is unavailable; true when it sounded. */
  play(category: SfxCategory, nowMs?: number): boolean;
  /** Master volume, 0 to 1. */
  setVolume(volume: number): void;
  getVolume(): number;
  /** The same volume as a 0 to 10 step. */
  setLevel(level: number): void;
  getLevel(): number;
  setMuted(muted: boolean): void;
  isMuted(): boolean;
}

/** Event IDs in `run.events` order, as the game's Events buffer holds them. */
export interface EventKinds { readonly length: number; readonly kind: ArrayLike<number> }

const clamp01 = (v: number): number => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));

/**
 * @param sound owns the AudioContext
 * @param volume starting volume, 0 to 1
 * @param clock milliseconds source for the throttle windows
 *
 * @example
 * const sfx = createSfx(sound, 0.7);
 * sfx.play('hit');
 */
export function createSfx(sound: Sound, volume = 0.7, clock: () => number = () => globalThis.performance?.now() ?? Date.now()): Sfx {
  let vol = clamp01(volume), muted = false;
  const last = new Map<SfxCategory, number>();
  return {
    setVolume(v) { vol = clamp01(v); },
    getVolume: () => vol,
    setLevel(level) { vol = clamp01(Math.round(level) / 10); },
    getLevel: () => Math.round(vol * 10),
    setMuted(m) { muted = Boolean(m); },
    isMuted: () => muted,
    play(category, nowMs = clock()) {
      const spec = SFX_SPECS[category];
      if (muted || vol <= 0 || !spec) return false;
      const ac = sound.context();
      if (!ac) return false;
      if (nowMs - (last.get(category) ?? -Infinity) < spec.cdMs) return false;
      try {
        const osc = ac.createOscillator(), amp = ac.createGain(), t = ac.currentTime || 0;
        osc.type = spec.type;
        osc.frequency.setValueAtTime(spec.freqStart, t);
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, spec.freqEnd), t + spec.dur);
        amp.gain.setValueAtTime(Math.max(0.001, spec.gain * vol), t);
        amp.gain.exponentialRampToValueAtTime(0.001, t + spec.dur);
        osc.connect(amp);
        amp.connect(ac.destination);
        osc.start(t);
        osc.stop(t + spec.dur + 0.01);
      } catch { return false; }
      last.set(category, nowMs);
      return true;
    },
  };
}

/** Plays the sound of every event in the buffer; unknown IDs are ignored. */
export function playEventsFrom(events: EventKinds, sfx: Pick<Sfx, 'play'>, nowMs?: number): void {
  for (let i = 0; i < events.length; i++) {
    const category = (EVENT_TO_SFX as Partial<Record<number, SfxCategory>>)[events.kind[i]!];
    if (category) sfx.play(category, nowMs);
  }
}
