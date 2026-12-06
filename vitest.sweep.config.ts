import { defineConfig } from 'vitest/config';

// The exhaustive sweeps left out of `npm test`: `npm run test:sweep`.
export default defineConfig({
  test: {
    include: ['src/**/*.sweep.test.ts'],
    environment: 'node',
  },
});
