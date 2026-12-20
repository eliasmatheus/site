/**
 * Every piece of the world, in drawing order. Environment layers span the whole trip; stages
 * hide themselves when the flight is far from them. To plug in a stage: give it its own file in
 * this folder, export a StageModule (core/stage.ts) and list it here once.
 *
 * Owner: Opus. Adding a line here is the only edit a new stage needs outside its own file.
 */
import type { StageModule } from '../core/stage';
import { rig } from '../image/look';
import { sky } from '../image/sky';
import { water } from '../image/water';
import { circles } from './circles';
import { blackhole } from './blackhole';
import { click } from './click';
import { dawn } from './dawn';
import { distance } from './distance';
import { liftoff } from './liftoff';
import { parentheses } from './parentheses';
import { pages } from './pages';
import { photograph } from './photograph';
import { portrait } from './portrait';
import { post } from './post';
import { rebuild } from './rebuild';
import { rigor } from './rigor';
import { scale } from './scale';
import { structures } from './structures';
import { test } from './test';

export const MODULES: readonly StageModule[] = [
  sky,
  rig,
  water,
  portrait,
  structures,
  circles,
  parentheses,
  post,
  distance,
  click,
  liftoff,
  pages,
  test,
  rebuild,
  rigor,
  scale,
  dawn,
  blackhole,
  photograph,
];

/**
 * The cost plan (round 4): a stage listed here exists only near the flight. It is created as the
 * flight comes within reach of the knots where it can be seen, and freed once it is far, with at
 * most three of them alive at once (core/app.ts). Stages not listed live the whole trip: the
 * environment, the portrait (seen again at the end), the church, the click's parentheses, the
 * cloud, and the stages with interface of their own in the page (rebuild's pins, the photograph).
 *
 * The ad (stages/post.ts) is out for now: it comes back as a place, not a phone in his hand.
 *
 * Each window is where the stage can be seen: [from knot, offset, to knot, offset]. In the order
 * of the trip (final script): the bay of doors and the tide (circles), the click,
 * the climb, No net (pages, test), the corridor and the escape (rigor, scale), In time (dawn).
 */
export const WINDOWS: Readonly<Record<string, readonly [string, number, string, number]>> = {
  circles: ['portrait', 0, 'cloud', 0.6],
  click: ['cloud', -0.3, 'liftoff', 0],
  // Made before It ran (the stop does not build), so the climb right after it is ready.
  liftoff: ['click', -0.8, 'rebuildIn', 1.4],
  pages: ['pages', -1.5, 'test', 1.1],
  test: ['test', -0.3, 'test', 0.65],
  rigor: ['rigor', -1.5, 'scale', 1.1],
  scale: ['rigor', 0.15, 'scale', 1.15],
  dawn: ['scale', -0.12, 'photograph', 0],
};
