import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Tests that create git repos and run the CLI take ~2 s alone and can pass 5 s under parallel load.
    testTimeout: 20_000
  }
});
