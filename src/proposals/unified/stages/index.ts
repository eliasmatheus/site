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
