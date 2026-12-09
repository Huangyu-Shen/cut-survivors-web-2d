import { describe, expect, it } from 'vitest';
import { sweepSchool } from './schools';

describe('barrage school sweep', () => {
  it('plays the matrix slice', () => {
    expect(sweepSchool('barrage')).toHaveLength(6);
  }, 1_500_000);
});
