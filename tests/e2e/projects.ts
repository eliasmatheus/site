import { test } from '@playwright/test';

/**
 * A test that runs on some projects only carries one `@on:<project>` tag per project. Declared
 * this way, the CI's slow lanes leave it out of the other projects' shards, so a shard is never
 * made of tests that skip (scripts/e2e-lanes.mjs).
 */
export const on = (...projects: string[]) => ({ tag: projects.map((p) => `@on:${p}`) });

/** Skips the running test on a project its `@on:` tags do not name. Untagged: every project. */
export const skipOffProject = (): void => {
  const info = test.info();
  const projects = info.tags.filter((t) => t.startsWith('@on:')).map((t) => t.slice(4));
  test.skip(
    projects.length > 0 && !projects.includes(info.project.name),
    `on ${projects.join(' and ')}`,
  );
};
