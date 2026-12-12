import { describe, expect, it } from 'vitest';
import { sweepSchool } from './schools';

describe('blast school sweep', () => {
  it('plays the matrix slice', () => {
    expect(sweepSchool('blast')).toHaveLength(6);
  }, 1_500_000);
});
