/**
 * Knobs the E2E tests turn before a page loads (`window.__testHooks`, tests/e2e/stage.ts).
 *
 * Only the test build has them: `__TEST_HOOKS__` is a constant the build writes in
 * (astro.config.mjs), true on the dev server and in a build with TEST_HOOKS=1, false in the
 * production build. Every use goes behind `TEST_HOOKS`, so the build drops the branch and
 * nothing of this reaches a visitor (the CI checks the production bundle for it).
 */
declare const __TEST_HOOKS__: boolean;

/** This build has test hooks (false in production: what depends on it is left out). */
export const TEST_HOOKS: boolean = __TEST_HOOKS__;

export interface TestHooks {
  /**
   * The Horizon draws at its lowest quality, all along: on a runner drawing WebGL on its CPU
   * every frame then costs about the same, instead of changing as quality goes down and up.
   */
  fixedQuality?: boolean;
  /**
   * The Horizon's shader clocks stand still (src/scenes/horizon/clock.ts): with reduced motion
   * the disk keeps a slowed clock on purpose, and a comparison in pixels needs it held.
   */
  frozenClock?: boolean;
}

/** The hooks this page was given, or none. */
export const testHooks = (): TestHooks =>
  (TEST_HOOKS && (window as { __testHooks?: TestHooks }).__testHooks) || {};
