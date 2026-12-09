import { describe, expect, it } from 'vitest';
import { sweepSchool } from './schools';

describe('melee school sweep', () => {
  it('plays the matrix slice', () => {
    expect(sweepSchool('melee')).toHaveLength(6);
  }, 1_500_000);
});
