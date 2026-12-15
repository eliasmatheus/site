/**
 * The traveller's walk to the lip of the plateau (the Start's first step, 0 to A in stops.ts),
 * as a pose for each point of it, 0 to 1. Pure, no three.js: src/start/main.ts applies it.
 * Past the lip he walks on down the path, in the front pass (launch.ts).
 *
 * His forward is +z: a turn of `ry` radians faces him along (sin ry, cos ry). He turns the way a
 * body turns (Astra, 15/12/2026): he looks at the base first, his shoulders follow 120 ms later,
 * he shifts his weight and takes two short pivot steps, each with one foot planted on the ground
 * while the other swings round (main.ts solves his hips and legs for those feet). The turn takes
 * 1.2 s; then he walks 1.9 m straight ahead in 2 s, easing in and out. The same progress on the
 * way up plays it back.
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
/** The step's length (s): the turn, then the walk (its autopilot, stops.ts, is the sum). */
export const TURN_S = 1.2;
export const STRIDE_S = 2;
const ALL_S = TURN_S + STRIDE_S;
/** Share of the walk's time spent turning. */
export const WALK_TURN = TURN_S / ALL_S;
/** How far he walks (m): to just short of the ledge's lip, about 2.9 m off (ledge.ts). */
export const WALK_M = 1.9;
/** How long he takes to get going and to come to a stop (s). */
const RAMP_S = 0.3;
/** How high a swinging foot is lifted (m). */
const LIFT_M = 0.07;

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const smoothIn = (a: number, b: number, x: number): number => {
  const k = clamp01((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};

/**
 * Time (0 to 1) at which a step played from rest by the autopilot reaches `f` of its progress.
 * The engine glides from rest to rest as a smoothstep in time (src/engine/pacing.ts, glideAt),
 * so a body moving in seconds reads its clock back from the progress this way.
 */
export const stepTime = (f: number): number => {
  const k = clamp01(f);
  return 0.5 - Math.sin(Math.asin(1 - 2 * k) / 3);
};

/**
 * Distance covered (0 to 1 of the whole) after `t` of `total` seconds, at a constant speed
 * between a ramp up and a ramp down of `ramp` seconds each; and the speed against the top one.
 */
export function rampedRun(t: number, total: number, ramp: number): { at: number; speed: number } {
  const r = Math.min(ramp, total / 2);
  const top = 1 / (total - r);
  const x = Math.min(total, Math.max(0, t));
  if (x < r) return { at: (top * x * x) / (2 * r), speed: x / r };
  if (x > total - r) {
    const left = total - x;
    return { at: 1 - (top * left * left) / (2 * r), speed: left / r };
  }
  return { at: top * (x - r / 2), speed: 1 };
}

/** Where his feet stand in his own frame (m, x to his left, z ahead), on his spot. */
export interface Stance {
  left: readonly [number, number];
  right: readonly [number, number];
}
export const STANCE: Stance = { left: [0.11, 0], right: [-0.11, 0] };

/** A foot on the ground plane, from his spot (m), how high it is lifted, and its heading. */
export interface Foot {
  x: number;
  z: number;
  lift: number;
  ry: number;
}

export interface WalkPose {
  /** His turn about y (radians): his hips and his feet. */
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
  /** How far his gaze (helmet) and his shoulders have turned, 0 to 1, ahead of his hips. */
  look: number;
  chest: number;
  /** His weight over his feet: -1 all on the right, 1 all on the left, 0 between. */
  weight: number;
  /** His feet while he turns on them, and how much they hold his legs (0: the clips do). */
  feet: { left: Foot; right: Foot; hold: number };
}

/** Each pivot step's span of the turn (s) and the share of the turn it takes. */
const STEPS = [
  { from: 0.22, to: 0.66, share: 0.55 },
  { from: 0.7, to: 1.14, share: 1 },
] as const;

const rot = (ry: number, p: readonly [number, number]): [number, number] => [
  p[0] * Math.cos(ry) + p[1] * Math.sin(ry),
  -p[0] * Math.sin(ry) + p[1] * Math.cos(ry),
];

/** His pose at `p` (0 on his spot, 1 at the lip), standing turned `rest` radians at first. */
export function walkPose(p: number, rest: number, stance: Stance = STANCE): WalkPose {
  const turnBy = Math.atan2(Math.sin(TOWER - rest), Math.cos(TOWER - rest));
  const t = stepTime(p) * ALL_S;
  // The foot on the outside of the turn holds first; the inner one opens the way.
  const firstHold: 'left' | 'right' = turnBy > 0 ? 'right' : 'left';
  const other = (k: 'left' | 'right'): 'left' | 'right' => (k === 'left' ? 'right' : 'left');

  // The turn, step by step: the hips turn about the planted foot, which never moves.
  let ry = rest;
  let d: [number, number] = [0, 0];
  const planted = {
    left: { at: rot(rest, stance.left), ry: rest },
    right: { at: rot(rest, stance.right), ry: rest },
  };
  const feet = {
    left: { x: planted.left.at[0], z: planted.left.at[1], lift: 0, ry: rest },
    right: { x: planted.right.at[0], z: planted.right.at[1], lift: 0, ry: rest },
  };
  let prevShare = 0;
  STEPS.forEach((st, i) => {
    const hold = i === 0 ? firstHold : other(firstHold);
    const swing = other(hold);
    const k = smoothIn(st.from, st.to, t);
    const ryFrom = rest + turnBy * prevShare;
    const ryTo = rest + turnBy * st.share;
    prevShare = st.share;
    if (k <= 0) return;
    const pin = planted[hold].at;
    const local = stance[hold];
    const at = (a: number): [number, number] => {
      const f = rot(a, local);
      return [pin[0] - f[0], pin[1] - f[1]];
    };
    ry = ryFrom + (ryTo - ryFrom) * k;
    d = at(ry);
    // The swinging foot, from where it stood to where it stands under the turned hips.
    const dEnd = at(ryTo);
    const endAt = rot(ryTo, stance[swing]);
    const from = planted[swing].at;
    const to: [number, number] = [dEnd[0] + endAt[0], dEnd[1] + endAt[1]];
    feet[swing] = {
      x: from[0] + (to[0] - from[0]) * k,
      z: from[1] + (to[1] - from[1]) * k,
      lift: LIFT_M * Math.sin(Math.PI * k),
      ry: planted[swing].ry + (ryTo - planted[swing].ry) * k,
    };
    // The foot that holds stays where it is and swivels on its ball with the hips.
    feet[hold] = { x: pin[0], z: pin[1], lift: 0, ry };
    if (k >= 1) {
      planted[swing] = { at: to, ry: ryTo };
      planted[hold] = { at: pin, ry: ryTo };
    }
  });

  // Then the walk, straight ahead, getting going and coming to a stop.
  const run = rampedRun(t - TURN_S, STRIDE_S, RAMP_S);
  const dist = t > TURN_S ? WALK_M * run.at : 0;
  const walking = t > TURN_S ? run.speed : 0;
  // His legs leave the planted feet to the clip as he gets going.
  const hold = 1 - smoothIn(TURN_S, TURN_S + RAMP_S, t);

  // His weight goes over the foot that holds before each step, and back between them.
  const lean = (from: number, to: number): number =>
    smoothIn(from - 0.16, from, t) * (1 - smoothIn(to - 0.1, to + 0.06, t));
  const side = (k: 'left' | 'right'): number => (k === 'left' ? 1 : -1);
  const first = STEPS[0];
  const second = STEPS[1];
  const weight =
    side(firstHold) * lean(first.from, first.to) - side(firstHold) * lean(second.from, second.to);

  return {
    ry,
    dx: d[0] + Math.sin(TOWER) * dist,
    dz: d[1] + Math.cos(TOWER) * dist,
    dist,
    turned: Math.min(1, Math.abs((ry - rest) / (turnBy || 1))),
    stride: walking,
    look: smoothIn(0, 0.62, t),
    chest: smoothIn(0.12, 0.74, t),
    weight,
    feet: { ...feet, hold: p > 0 ? hold : 0 },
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
