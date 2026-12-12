import { describe, expect, it } from 'vitest';
import { BOSS_SCALING, DIFFICULTY, characterById } from '../../../src/content';
import { buildRunConfig } from '../../../src/app/run-config';
import { createRun, foeHp, moveDamageScale, stepDifficulty, type Run } from '../../../src/game';
import { levelCorrection } from '../../../src/game/boss/boss1';

function runOn(floor: number): Run {
  const run = createRun({ character: characterById('sword-precision'), ...buildRunConfig(5) });
  run.layerIndex = floor;
  run.phase = 'field';
  return run;
}
const build = { hp: 1000, playerLevel: 5, foeLevel: 5 };

describe('foeHp', () => {
  it('is the foe\'s hit points times the level correction and the cut term', () => {
    const run = runOn(0);
    const expected = Math.round(1000 * levelCorrection(8, 5, BOSS_SCALING) * (1 + 0.1 * 3));
    expect(foeHp(run, { hp: 1000, playerLevel: 8, foeLevel: 5, cuts: 3, perCut: 0.1 })).toBe(expected);
  });

  it('caps the correction and cut term together at bossScaleCap', () => {
    const run = runOn(0);
    expect(foeHp(run, { ...build, cuts: 1000, perCut: 1 })).toBe(Math.round(1000 * DIFFICULTY.bossScaleCap));
  });

  it('follows the hidden adjustment by the hp weight', () => {
    const run = runOn(0);
    const flat = foeHp(run, build);
    run.difficulty.level = -DIFFICULTY.adaptive.easeMax;
    expect(foeHp(run, build)).toBe(Math.round(flat * (1 - DIFFICULTY.adaptive.easeMax * DIFFICULTY.adaptive.scaleWeights.hp)));
  });

  it('stays put in a BOSS fight whatever the player does afterwards', () => {
    const run = runOn(0);
    run.difficulty.level = -0.1;
    run.phase = 'boss';
    const born = foeHp(run, build);
    const dmg = moveDamageScale(run);
    for (let i = 0; i < 60 * 200; i++) { run.clock.elapsed += 1 / 60; run.player.hp = 1; stepDifficulty(run, 1 / 60); }
    expect(foeHp(run, build)).toBe(born);
    expect(moveDamageScale(run)).toBe(dmg);
  });
});

describe('moveDamageScale', () => {
  it('uses the floor base of that floor (index 0 is floor one)', () => {
    for (let floor = 0; floor < 3; floor++) {
      expect(moveDamageScale(runOn(floor))).toBeCloseTo(DIFFICULTY.baseLayers[floor]!.damage);
    }
  });

  it('follows the hidden adjustment by the damage weight', () => {
    const run = runOn(1);
    run.difficulty.level = DIFFICULTY.adaptive.pushMax;
    expect(moveDamageScale(run)).toBeCloseTo(DIFFICULTY.baseLayers[1]!.damage * (1 + DIFFICULTY.adaptive.pushMax * DIFFICULTY.adaptive.scaleWeights.damage));
  });
});
