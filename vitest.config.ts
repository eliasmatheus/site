import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'perf/**/*.test.ts'],
    environment: 'node',
  },
});
