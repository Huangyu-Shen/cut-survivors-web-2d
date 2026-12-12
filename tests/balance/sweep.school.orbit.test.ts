import { describe, expect, it } from 'vitest';
import { sweepSchool } from './schools';

describe('orbit school sweep', () => {
  it('plays the matrix slice', () => {
    expect(sweepSchool('orbit')).toHaveLength(6);
  }, 1_500_000);
});
