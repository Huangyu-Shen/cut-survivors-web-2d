import { describe, expect, it } from 'vitest';
import { sweepSchool } from './schools';

describe('summon school sweep', () => {
  it('plays the matrix slice', () => {
    expect(sweepSchool('summon')).toHaveLength(6);
  }, 1_500_000);
});
