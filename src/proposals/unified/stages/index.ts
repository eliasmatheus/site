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
import { click } from './click';
import { dawn } from './dawn';
import { distance } from './distance';
import { liftoff } from './liftoff';
import { parentheses } from './parentheses';
import { pages } from './pages';
import { photograph } from './photograph';
import { post } from './post';
import { portrait } from './portrait';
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
  circles,
  structures,
  parentheses,
  distance,
  post,
  click,
  liftoff,
  pages,
  test,
  rebuild,
  rigor,
  scale,
  dawn,
  photograph,
];

/**
 * The cost plan (round 4): a stage listed here exists only near the flight. It is created as the
 * flight comes within reach of the knots where it can be seen, and freed once it is far, with at
 * most three of them alive at once (core/app.ts). Stages not listed live the whole trip: the
 * environment, the portrait (seen again at the end), the church, the click's parentheses, the
 * cloud, and the stages with interface of their own in the page (rebuild's pins, the print).
 *
 * Each window is where the stage can be seen: [from knot, offset, to knot, offset].
 */
export const WINDOWS: Readonly<Record<string, readonly [string, number, string, number]>> = {
  circles: ['portrait', 0, 'door', 0.8],
  post: ['cloud', -0.45, 'click', 0.1],
  click: ['cloud', -0.3, 'liftoff', 0],
  liftoff: ['above', -1.2, 'rebuildIn', 1.4],
  pages: ['pages', -1.5, 'test', 1.1],
  test: ['pages', 0.1, 'test', 1],
  rigor: ['rigor', -1.5, 'scale', 1.1],
  scale: ['rigor', 0.15, 'scale', 1.15],
  dawn: ['scale', -0.12, 'photograph', 0],
};
