import { describe, expect, it } from 'vitest';
import { EVENT_TO_SFX, SFX_CATEGORIES, SFX_SPECS, createSfx, createSound, playEventsFrom } from '../../../src/audio';
import { ALL_GAME_EVENTS, EVT_HIT, EVT_LEVEL_UP } from '../../../src/game';

/** A fake AudioContext that counts the tones it was asked to start and their peak gains. */
function fakeContext() {
  const log = { starts: 0, peaks: [] as number[] };
  const ac = {
    state: 'running', currentTime: 0, destination: {},
    resume: () => Promise.resolve(),
    createOscillator: () => ({ type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() { log.starts++; }, stop() {} }),
    createGain: () => ({ gain: { setValueAtTime(v: number) { if (!log.peaks.length || log.peaks.length % 2 === 0) log.peaks.push(v); else log.peaks.push(-1); }, exponentialRampToValueAtTime() {} }, connect() {} }),
  };
  return { ac: ac as unknown as AudioContext, log };
}

function setup(volume = 0.7) {
  const { ac, log } = fakeContext();
  const sound = createSound(() => ac);
  sound.unlock();
  return { sfx: createSfx(sound, volume, () => 0), log };
}

describe('EVENT_TO_SFX', () => {
  it('covers every game event with a legal category', () => {
    for (const id of ALL_GAME_EVENTS) {
      const category = (EVENT_TO_SFX as Record<number, string | undefined>)[id];
      expect(category, `event ${id}`).toBeDefined();
      expect(SFX_CATEGORIES).toContain(category);
    }
    expect(Object.keys(EVENT_TO_SFX)).toHaveLength(ALL_GAME_EVENTS.length);
  });

  it('keeps every throttle window within 45-120ms', () => {
    for (const c of SFX_CATEGORIES) expect(SFX_SPECS[c].cdMs).toBeGreaterThanOrEqual(45), expect(SFX_SPECS[c].cdMs).toBeLessThanOrEqual(120);
    expect(SFX_CATEGORIES).toHaveLength(10);
  });
});

describe('throttle', () => {
  it('sounds 50 same-frame hits once, and again after the window', () => {
    const { sfx, log } = setup();
    for (let i = 0; i < 50; i++) sfx.play('hit', 1000);
    expect(log.starts).toBe(1);
    expect(sfx.play('hit', 1000 + SFX_SPECS.hit.cdMs - 1)).toBe(false);
    expect(sfx.play('hit', 1000 + SFX_SPECS.hit.cdMs)).toBe(true);
    expect(log.starts).toBe(2);
  });

  it('throttles each category on its own', () => {
    const { sfx, log } = setup();
    expect(sfx.play('hit', 500)).toBe(true);
    expect(sfx.play('pickup', 500)).toBe(true);
    expect(log.starts).toBe(2);
  });

  it('plays events from a buffer through the map', () => {
    const { sfx, log } = setup();
    playEventsFrom({ length: 3, kind: [EVT_HIT, EVT_HIT, EVT_LEVEL_UP] }, sfx, 0);
    expect(log.starts).toBe(2);
  });
});

describe('mute and volume', () => {
  it('stays silent while muted', () => {
    const { sfx, log } = setup();
    sfx.setMuted(true);
    expect(sfx.isMuted()).toBe(true);
    expect(sfx.play('hurt', 0)).toBe(false);
    expect(log.starts).toBe(0);
    sfx.setMuted(false);
    expect(sfx.play('hurt', 0)).toBe(true);
  });

  it('clamps 0..1 volume and scales the gain', () => {
    const a = setup(1), b = setup(0.5);
    a.sfx.play('levelup', 0); b.sfx.play('levelup', 0);
    expect(a.log.peaks[0]).toBeCloseTo(SFX_SPECS.levelup.gain);
    expect(b.log.peaks[0]).toBeCloseTo(SFX_SPECS.levelup.gain / 2);
    a.sfx.setVolume(7); expect(a.sfx.getVolume()).toBe(1);
    a.sfx.setVolume(-1); expect(a.sfx.getVolume()).toBe(0);
    expect(a.sfx.play('levelup', 9999)).toBe(false);
  });

  it('maps the 0..10 level onto the volume', () => {
    const { sfx } = setup();
    sfx.setLevel(10); expect(sfx.getVolume()).toBe(1);
    sfx.setLevel(3); expect(sfx.getVolume()).toBeCloseTo(0.3); expect(sfx.getLevel()).toBe(3);
    sfx.setLevel(99); expect(sfx.getLevel()).toBe(10);
    sfx.setLevel(0); expect(sfx.play('shoot', 0)).toBe(false);
  });
});

describe('graceful degradation', () => {
  it('does nothing before unlock', () => {
    const { ac } = fakeContext();
    const sfx = createSfx(createSound(() => ac), 0.7, () => 0);
    expect(sfx.play('hit', 0)).toBe(false);
  });

  it('survives an AudioContext that cannot be made', () => {
    const sound = createSound(() => { throw new Error('no WebAudio'); });
    const sfx = createSfx(sound, 0.7, () => 0);
    expect(() => sound.unlock()).not.toThrow();
    expect(sfx.play('hit', 0)).toBe(false);
  });

  it('survives a context whose oscillator throws, without eating the throttle slot', () => {
    let broken = true;
    const { ac, log } = fakeContext();
    const real = ac.createOscillator.bind(ac);
    (ac as unknown as { createOscillator: () => unknown }).createOscillator = () => { if (broken) throw new Error('boom'); return real(); };
    const sound = createSound(() => ac); sound.unlock();
    const sfx = createSfx(sound, 0.7, () => 0);
    expect(sfx.play('hit', 0)).toBe(false);
    broken = false;
    expect(sfx.play('hit', 1)).toBe(true);
    expect(log.starts).toBe(1);
  });
});
