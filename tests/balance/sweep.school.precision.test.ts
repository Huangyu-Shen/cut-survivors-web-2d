import { describe, expect, it } from 'vitest';
import { sweepSchool } from './schools';

describe('precision school sweep', () => {
  it('plays the matrix slice', () => {
    expect(sweepSchool('precision')).toHaveLength(6);
  }, 1_500_000);
});
