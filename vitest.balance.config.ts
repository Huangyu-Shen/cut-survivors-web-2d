// Whole-run balance checks: slow, so apart from `npm test`. Run with `npm run balance`.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['tests/balance/**/*.test.ts'], testTimeout: 1_800_000 },
});
