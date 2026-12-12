import { describe, expect, it } from 'vitest';
import { sweepSchool } from './schools';

describe('shot school sweep', () => {
  it('plays the matrix slice', () => {
    expect(sweepSchool('shot')).toHaveLength(6);
  }, 1_500_000);
});
