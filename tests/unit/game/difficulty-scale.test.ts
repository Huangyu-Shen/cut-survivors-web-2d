import { describe, expect, it } from 'vitest';
import { DIFFICULTY, LAYERS, type DifficultyTuning } from '../../../src/content';
import { buildRunConfig } from '../../../src/app/run-config';
import { baseDamageScale, createRun, difficultyScale, moveDamageScale, timeAtTargetCap } from '../../../src/game';
import { characterById } from '../../../src/content';

function runOn(floor: number, tuning: DifficultyTuning | null = DIFFICULTY) {
  const { difficulty: _own, ...config } = buildRunConfig(7);
  const run = createRun({ character: characterById('sword-precision'), ...config, ...(tuning ? { difficulty: tuning } : {}) });
  run.layerIndex = floor;
  run.layerStart = run.t;
  return run;
}

describe('difficultyScale', () => {
  it('gives each floor its base column times its opening curve value before the crowd reaches the cap', () => {
    LAYERS.forEach((_, floor) => {
      const run = runOn(floor);
      const base = DIFFICULTY.baseLayers[floor]!;
      const open = DIFFICULTY.curve[floor]![0]![1];
      expect(difficultyScale(run)).toMatchObject({ count: 1, rate: 1 });
      expect(difficultyScale(run).hp).toBeCloseTo(base.hp * open);
      expect(difficultyScale(run).damage).toBeCloseTo(base.damage * open);
    });
  });

  it('follows the adjustment level on every stat by its weight', () => {
    const run = runOn(0);
    const flat = difficultyScale(run);
    const w = DIFFICULTY.adaptive.scaleWeights;
    run.difficulty.level = -DIFFICULTY.adaptive.easeMax;
    const eased = difficultyScale(run);
    expect(eased.hp).toBeCloseTo(flat.hp * (1 - DIFFICULTY.adaptive.easeMax * w.hp));
    expect(eased.count).toBeCloseTo(1 - DIFFICULTY.adaptive.easeMax * w.count);
    expect(eased.rate).toBeCloseTo(1 - DIFFICULTY.adaptive.easeMax * w.rate);
  });

  it('grows hp and damage by their per-minute share once the cap has been held', () => {
    const run = runOn(0);
    const base = DIFFICULTY.baseLayers[0]!;
    run.clock.elapsed = run.layerStart + timeAtTargetCap(LAYERS[0]!) + 120;
    const scale = difficultyScale(run);
    const last = DIFFICULTY.curve[0]!.at(-1)![1];
    expect(scale.hp).toBeCloseTo(base.hp * last * (1 + 2 * DIFFICULTY.rage.hpPerMinute));
    expect(scale.damage).toBeCloseTo(base.damage * last * (1 + 2 * DIFFICULTY.rage.damagePerMinute));
  });

  it('leaves the BOSS moves on the floor base, not on the rage growth', () => {
    const run = runOn(1);
    run.clock.elapsed = run.layerStart + timeAtTargetCap(LAYERS[1]!) + 300;
    expect(moveDamageScale(run)).toBe(DIFFICULTY.baseLayers[1]!.damage);
    expect(baseDamageScale(run)).toBe(DIFFICULTY.baseLayers[1]!.damage);
    expect(difficultyScale(run).damage).toBeGreaterThan(moveDamageScale(run));
  });

  it('uses the enemy\'s own numbers when a run is built without a difficulty table', () => {
    const run = runOn(2, null);
    expect(difficultyScale(run)).toEqual({ hp: 1, damage: 1, count: 1, rate: 1 });
  });
});
