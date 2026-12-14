import { configDefaults, defineConfig } from 'vitest/config';

// Two projects (docs/arquitetura.md, the testing section):
// - core: what stays true when a scene changes (the models, the scroll engine on made-up scenes,
//   the performance gate's rules). `npm test` and every pull request run it.
// - journey: tests bound to the scenes, their timings and the real registry. Off the default
//   path while the journey is being explored; `npm run test:journey` or `npm run test:all`.
const JOURNEY = [
  'src/scenes/**/*.test.ts',
  'src/start/**/*.test.ts',
  // These two walk the real registry, so they change with every scene.
  'src/engine/pacer.journey.test.ts',
  'src/engine/transitions.test.ts',
];

export default defineConfig({
  // Test hooks are a build constant (astro.config.mjs): off, as in production.
  define: { __TEST_HOOKS__: 'false' },
  test: {
    environment: 'node',
    projects: [
      {
        extends: true,
        test: {
          name: 'core',
          include: ['src/**/*.test.ts', 'perf/**/*.test.ts'],
          exclude: [...configDefaults.exclude, ...JOURNEY],
        },
      },
      { extends: true, test: { name: 'journey', include: JOURNEY } },
    ],
  },
});
