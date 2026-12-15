/**
 * The traveller's walk to the lip of the plateau (the Start's first step, 0 to A in stops.ts),
 * as a pose for each point of it, 0 to 1. Pure, no three.js: src/start/main.ts applies it.
 * Past the lip he walks on down the path, in the front pass (launch.ts).
 *
 * His forward is +z: a turn of `ry` radians faces him along (sin ry, cos ry). He first turns on
 * his spot to face the tower, the short way round, and only then walks straight ahead, so he
 * never moves backwards or sideways. The same progress on the way up plays it back.
 */

import { EDGE } from './stops';

/** The painting's frame (px) and the hero camera's lens. */
const IW = 1672;
const IH = 941;
const FOV = Math.PI / 6;
/** The launch tower's x in the painting (px). It is far off: he heads along the camera's ray. */
const TOWER_X = 1168;

/** His heading to the tower (radians, as a turn about y). */
export const TOWER = Math.atan2((2 * TOWER_X) / IW - 1, -1 / (Math.tan(FOV / 2) * (IW / IH)));
/** Share of the walk spent turning on his spot. */
export const WALK_TURN = 0.3;
/** How far he walks (m): to just short of the ledge's lip, about 2.9 m off (ledge.ts). */
export const WALK_M = 1.9;

const smooth01 = (x: number): number => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
};

export interface WalkPose {
  /** His turn about y (radians). */
  ry: number;
  /** How far he has moved from his spot (m), along x and z. */
  dx: number;
  dz: number;
  /** Distance walked (m), for the clip's time. */
  dist: number;
  /** How far he has turned to the tower, 0 to 1. */
  turned: number;
  /** Weight of the walking clip over the idle one, 0 to 1. */
  stride: number;
}

/** His pose at `p` (0 on his spot, 1 at the lip), standing turned `rest` radians at first. */
export function walkPose(p: number, rest: number): WalkPose {
  const turnBy = Math.atan2(Math.sin(TOWER - rest), Math.cos(TOWER - rest));
  const turned = smooth01(p / WALK_TURN);
  const along = smooth01((p - WALK_TURN) / (1 - WALK_TURN));
  const dist = WALK_M * along;
  return {
    ry: rest + turnBy * turned,
    dx: Math.sin(TOWER) * dist,
    dz: Math.cos(TOWER) * dist,
    dist,
    turned,
    stride: p > 0 ? Math.min(1, along * 6, (1 - along) * 6) : 0,
  };
}

/** How long his whole walk takes when he catches up with the scroll (ms): the autopilot's. */
export const CATCH_UP_MS = 3200;

/**
 * Where the scene is shown after `ms` more of catching up, from `shown` towards the scroll's
 * `target` (both the scene's progress): his walk at the autopilot's pace, never past the
 * scroll. Past the lip nothing more is played late: he is where the scroll is.
 */
export function catchUp(shown: number, target: number, ms: number): number {
  const next = shown + (Math.max(0, ms) / CATCH_UP_MS) * EDGE;
  return next >= EDGE ? target : Math.min(target, next);
}

/**
 * How long he holds the plate's pose once his first frame is drawn: the painting's fade in over
 * the plate (Start.astro, its canvas's 0.6 s transition) and a few frames to spare, so the
 * plate is gone before he moves. Only then does he turn to catch up with the scroll.
 */
export const HANDOFF_MS = 750;
