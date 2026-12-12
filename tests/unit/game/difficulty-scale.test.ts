import { describe, expect, it } from 'vitest';
import { DIFFICULTY, LAYERS, type DifficultyTuning } from '../../../src/content';
import { buildRunConfig } from '../../../src/app/run-config';
import { baseDamageScale, createRun, difficultyScale, foeHp, moveDamageScale, spawnElite, stepSpawn, timeAtTargetCap } from '../../../src/game';
import { cutScale } from '../../../src/game/boss/cut-math';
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

describe('the hidden adjustment reaches what it should and nothing else', () => {
  const ends = [-DIFFICULTY.adaptive.easeMax, 0, DIFFICULTY.adaptive.pushMax];

  it('puts BOSS and elite move damage on base x (1 + level x weight), also long after the cap', () => {
    const run = runOn(1);
    run.clock.elapsed = run.layerStart + timeAtTargetCap(LAYERS[1]!) + 600;
    for (const level of ends) {
      run.difficulty.level = level;
      expect(moveDamageScale(run)).toBeCloseTo(DIFFICULTY.baseLayers[1]!.damage * (1 + level * DIFFICULTY.adaptive.scaleWeights.damage));
    }
  });

  it('keeps what a card preview shows at the floor base at every level and every pace', () => {
    LAYERS.forEach((_, floor) => {
      const run = runOn(floor);
      for (const level of ends) {
        for (const late of [0, timeAtTargetCap(LAYERS[floor]!) + 600]) {
          run.difficulty.level = level;
          run.clock.elapsed = run.layerStart + late;
          expect(cutScale(run).damageScale).toBe(DIFFICULTY.baseLayers[floor]!.damage);
        }
      }
    });
  });

  it('scales a newly spawned enemy, the crowd cap and the spawn count by the current factors', () => {
    const spawnAt = (level: number) => {
      const run = runOn(0);
      run.phase = 'field';
      run.difficulty.level = level;
      run.clock.elapsed = run.layerStart + 20;
      stepSpawn(run.enemies, run, run.enemyDefs, run.fieldW, run.fieldH, 100);
      return { run, scale: difficultyScale(run) };
    };
    const flat = spawnAt(0), eased = spawnAt(-DIFFICULTY.adaptive.easeMax);
    expect(eased.run.enemies.enemies[0]!.kind).toBe(flat.run.enemies.enemies[0]!.kind);
    expect(eased.run.enemies.enemies[0]!.hp / flat.run.enemies.enemies[0]!.hp).toBeCloseTo(eased.scale.hp / flat.scale.hp);
    expect(eased.run.enemies.enemies[0]!.damage / flat.run.enemies.enemies[0]!.damage).toBeCloseTo(eased.scale.damage / flat.scale.damage);
    expect(eased.run.enemies.cap).toBeLessThan(flat.run.enemies.cap);
    expect(flat.run.enemies.spawned).toBe(flat.run.enemies.enemies.length);
    expect(eased.run.enemies.spawned).toBe(eased.run.enemies.enemies.length);
  });

  it('builds an elite from foeHp, so the frozen adjustment lands on its hit points', () => {
    const hpAt = (level: number) => {
      const run = runOn(0);
      run.difficulty.level = level;
      return spawnElite(run, 'hunter', 0, 0)!.hp;
    };
    const w = DIFFICULTY.adaptive.scaleWeights.hp, push = DIFFICULTY.adaptive.pushMax;
    expect(hpAt(push) / hpAt(0)).toBeCloseTo(1 + push * w, 1);
    const run = runOn(0);
    expect(foeHp(run, { hp: 100, playerLevel: 1, foeLevel: 1 })).toBeGreaterThan(0);
  });
});
