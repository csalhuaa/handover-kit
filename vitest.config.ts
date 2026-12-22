import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Tests that create git repos and run the CLI take ~2 s alone and can pass 5 s under parallel load.
    testTimeout: 20_000,
    // The UI suites start Chromium and the CLI server; under full parallel load their setup can exceed the default.
    hookTimeout: 120_000,
    // Leave headroom for the processes the tests spawn (git, node CLI, Chromium, Word conversions).
    maxWorkers: '50%',
    minWorkers: 1
  }
});
