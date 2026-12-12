import { describe, expect, it } from 'vitest';
import { DIFFICULTY, LAYERS, characterById } from '../../../src/content';
import { buildRunConfig } from '../../../src/app/run-config';
import { createRun, stepDifficulty, strainOf, readSignals, type Run } from '../../../src/game';

const A = DIFFICULTY.adaptive;
const STEP = 1 / 60;

function freshRun(pin?: 'ease' | 'push' | 'base'): Run {
  const run = createRun({ character: characterById('sword-precision'), ...buildRunConfig(3), ...(pin ? { difficultyPin: pin } : {}) });
  run.phase = 'field';
  return run;
}

/** Plays `seconds` of a fake player: damage per second as a share of max hp, kill share of spawns. */
function play(run: Run, seconds: number, opts: { hurt: number; killShare: number; hpShare: number }): void {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    run.clock.elapsed += STEP;
    run.telemetry.damageTaken += opts.hurt * run.player.maxHp * STEP;
    const spawn = 10 * STEP;
    run.enemies.spawned += spawn;
    run.kills += spawn * opts.killShare;
    run.player.hp = run.player.maxHp * opts.hpShare;
    stepDifficulty(run, STEP);
  }
}
const struggling = { hurt: 0.1, killShare: 0.1, hpShare: 0.1 };
const thriving = { hurt: 0, killShare: 1, hpShare: 1 };

describe('stepDifficulty', () => {
  it('eases a struggling player, never below -easeMax, in steps no bigger than maxStepDown', () => {
    const run = freshRun();
    let prev = 0, biggest = 0;
    for (let s = 0; s < 400; s++) {
      play(run, 1, struggling);
      biggest = Math.max(biggest, Math.abs(run.difficulty.level - prev));
      prev = run.difficulty.level;
    }
    expect(run.difficulty.level).toBeCloseTo(-A.easeMax);
    expect(biggest).toBeLessThanOrEqual(A.maxStepDown + 1e-9);
  });

  it('pushes a thriving player slightly harder, never above +pushMax, in steps no bigger than pushStep', () => {
    const run = freshRun();
    let prev = 0, biggest = 0;
    for (let s = 0; s < 600; s++) {
      play(run, 1, thriving);
      biggest = Math.max(biggest, Math.abs(run.difficulty.level - prev));
      prev = run.difficulty.level;
    }
    expect(run.difficulty.level).toBeCloseTo(A.pushMax);
    expect(biggest).toBeLessThanOrEqual(A.pushStep + 1e-9);
  });

  it('does not move during the grace seconds at the start of a floor', () => {
    const run = freshRun();
    play(run, A.graceSeconds - 1, struggling);
    expect(run.difficulty.level).toBe(0);
  });

  it('does not move at all while the BOSS fight runs', () => {
    const run = freshRun();
    play(run, 120, struggling);
    const before = run.difficulty.level;
    expect(before).toBeLessThan(0);
    run.phase = 'boss';
    play(run, 200, thriving);
    expect(run.difficulty.level).toBe(before);
    play(run, 200, struggling);
    expect(run.difficulty.level).toBe(before);
  });

  it('ignores one bad window: strain rises, but the level waits for the struggle to hold', () => {
    const run = freshRun();
    play(run, A.graceSeconds + A.window, thriving);
    play(run, A.window, struggling);
    expect(run.difficulty.strain).toBeGreaterThan(0);
    expect(run.difficulty.easeStreak).toBeLessThan(A.easeHold);
    expect(run.difficulty.level).toBeGreaterThanOrEqual(0);
    play(run, A.window * 2, thriving);
    expect(run.difficulty.level).toBeGreaterThanOrEqual(0);
  });

  it('does not judge before a share of the window has been seen', () => {
    const run = freshRun();
    play(run, A.graceSeconds + A.window * A.minHistoryShare * 0.5, struggling);
    expect(run.difficulty.strain).toBe(0);
  });

  it('gives the ease back faster than it gave it', () => {
    expect(A.maxStepUp).toBeGreaterThan(A.maxStepDown);
  });

  it('takes back the ease once the player recovers, faster than it was given', () => {
    const run = freshRun();
    play(run, 200, struggling);
    expect(run.difficulty.level).toBeLessThan(0);
    play(run, 600, thriving);
    expect(run.difficulty.level).toBeGreaterThanOrEqual(0);
  });

  it('keeps half the adjustment when a new floor starts', () => {
    const run = freshRun();
    play(run, 300, struggling);
    const before = run.difficulty.level;
    run.layerIndex = 1;
    run.layerStart = run.t;
    play(run, 1, thriving);
    expect(run.difficulty.level).toBeCloseTo(before * A.carryOver);
    expect(run.difficulty.layerIndex).toBe(1);
    expect(run.difficulty.strain).toBe(0);
    expect(run.difficulty.snaps.length).toBeLessThanOrEqual(1);
  });

  it('holds a pinned run at its end from the first step and never moves it', () => {
    expect(freshRun('ease').difficulty.level).toBeCloseTo(-A.easeMax);
    expect(freshRun('push').difficulty.level).toBeCloseTo(A.pushMax);
    const run = freshRun('base');
    play(run, 300, struggling);
    expect(run.difficulty.level).toBe(0);
  });

  it('is deterministic: the same play gives the same level', () => {
    const a = freshRun(), b = freshRun();
    play(a, 150, struggling); play(b, 150, struggling);
    expect(a.difficulty).toEqual(b.difficulty);
  });
});

describe('strainOf', () => {
  it('needs at least minSignals over their lines: being hit while the kills keep up is not struggle', () => {
    expect(strainOf({ taken: 1, lowHp: 0, killLag: 0 }, A)).toBe(0);
    expect(strainOf({ taken: 1, lowHp: 1, killLag: 0 }, A)).toBeGreaterThan(0);
  });

  it('reads kill lag as the share of spawns not killed', () => {
    const from = { t: 0, damageTaken: 0, lowHpTime: 0, kills: 0, spawned: 0 };
    const to = { t: 30, damageTaken: 0, lowHpTime: 0, kills: 30, spawned: 100 };
    expect(readSignals(from, to, 100).killLag).toBeCloseTo(0.7);
  });
});

describe('the table', () => {
  it('covers every floor', () => {
    expect(DIFFICULTY.curve).toHaveLength(LAYERS.length);
    expect(A.maxStepDown).toBeLessThan(A.maxStepUp);
    expect(A.pushStep).toBeLessThanOrEqual(A.maxStepDown);
  });
});

describe('telemetry', () => {
  it('records the level and strain on the floor\'s own record at each evaluation', () => {
    const run = freshRun();
    play(run, 200, struggling);
    const stat = run.telemetry.layerStats.find(s => s.layerIndex === 0)!;
    expect(stat.difficultyLevel).toBe(run.difficulty.level);
    expect(stat.difficultyStrain).toBeGreaterThan(0);
  });
});
