import { describe, expect, it } from 'vitest';
import { sweepSchool } from './schools';

describe('guard school sweep', () => {
  it('plays the matrix slice', () => {
    expect(sweepSchool('guard')).toHaveLength(6);
  }, 1_500_000);
});
