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
import { click } from './click';
import { dawn } from './dawn';
import { distance } from './distance';
import { liftoff } from './liftoff';
import { parentheses } from './parentheses';
import { photograph } from './photograph';
import { portrait } from './portrait';
import { rebuild } from './rebuild';
import { structures } from './structures';

export const MODULES: readonly StageModule[] = [
  sky,
  rig,
  water,
  portrait,
  structures,
  parentheses,
  distance,
  click,
  liftoff,
  rebuild,
  dawn,
  photograph,
];
