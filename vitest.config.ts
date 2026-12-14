import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Test hooks are a build constant (astro.config.mjs): off, as in production.
  define: { __TEST_HOOKS__: 'false' },
  test: {
    include: ['src/**/*.test.ts', 'perf/**/*.test.ts'],
    environment: 'node',
  },
});
