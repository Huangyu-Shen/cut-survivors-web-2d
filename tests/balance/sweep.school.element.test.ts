import { describe, expect, it } from 'vitest';
import { sweepSchool } from './schools';

describe('element school sweep', () => {
  it('plays the matrix slice', () => {
    expect(sweepSchool('element')).toHaveLength(6);
  }, 1_500_000);
});
