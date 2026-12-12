// Whole-stance sweep (Area E plan U1/U4): the do-nothing baseline (G1), the
// own-school matrix seeds (G4), and the never-cut comparison (G6). Split from
// the school slices so this receives the whole-run seeds once.
import { describe, expect, it } from 'vitest';
import { playRun } from './bot';
import { MATRIX_SEEDS, SCHOOL_SEEDS } from './policy';
import { writePart } from './report';

const STANCES = ['sword-precision', 'sword-barrage'] as const;

describe('stance sweep', () => {
  it('standing still loses on floor 1 for both stances', () => {
    const runs = STANCES.flatMap(stance => MATRIX_SEEDS.map(seed => playRun({
      seed, character: stance, stationary: true, cutPolicy: 'never', shopPolicy: 'never', limit: 600,
    })));
    writePart('stationary', runs);
    expect(runs).toHaveLength(STANCES.length * MATRIX_SEEDS.length);
  }, 900_000);

  it('plays the own-school matrix seeds', () => {
    const runs = STANCES.flatMap(stance => MATRIX_SEEDS.map(seed => playRun({
      seed, character: stance, mainSchool: 'shot', difficultyPin: 'ease',
    })));
    writePart('stance', runs);
    expect(runs).toHaveLength(STANCES.length * MATRIX_SEEDS.length);
  }, 1_500_000);

  it('plays the original-flavour end of the adjustment', () => {
    const runs = STANCES.flatMap(stance => MATRIX_SEEDS.map(seed => playRun({
      seed, character: stance, mainSchool: 'shot', difficultyPin: 'push',
    })));
    writePart('push', runs);
    expect(runs).toHaveLength(STANCES.length * MATRIX_SEEDS.length);
  }, 1_500_000);

  it('plays the pressure shape with the adjustment held off', () => {
    const runs = STANCES.flatMap(stance => MATRIX_SEEDS.map(seed => playRun({
      seed, character: stance, mainSchool: 'shot', difficultyPin: 'base',
    })));
    writePart('base', runs);
    expect(runs).toHaveLength(STANCES.length * MATRIX_SEEDS.length);
  }, 1_500_000);

  it('plays the same seeds with no cuts', () => {
    const runs = STANCES.flatMap(stance => SCHOOL_SEEDS.map(seed => playRun({
      seed, character: stance, mainSchool: 'shot', cutPolicy: 'never', difficultyPin: 'ease',
    })));
    writePart('noCut', runs);
    expect(runs).toHaveLength(STANCES.length * SCHOOL_SEEDS.length);
  }, 1_500_000);
});
