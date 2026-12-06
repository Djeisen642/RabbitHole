import { configDefaults, defineConfig } from 'vitest/config';

// Unit tests cover pure logic in src/shared and src/server/core. Kept separate
// from vite.config.ts so tests don't load the Devvit build plugin.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    // The slow exhaustive sweeps run in CI (vitest.sweep.config.ts), so a
    // deploy from a phone stays quick.
    exclude: [...configDefaults.exclude, 'src/**/*.sweep.test.ts'],
    environment: 'node',
    // One worker per file costs more than these tests; none leak state.
    isolate: false,
  },
});
