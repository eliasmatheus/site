/**
 * The character picked (Elias, 15/12/2026): from the select screen he turns to his left and
 * walks out of the frame, a short beat that says the game is starting, then the picture cuts to
 * the launch (launch.ts). The Start's first step, 0 to BASE in stops.ts, as a pose for each
 * point of it, 0 to 1. Pure, no three.js: src/start/main.ts applies it.
 *
 * His forward is +z: a turn of `ry` radians faces him along (sin ry, cos ry). The camera looks
 * down -z, so the screen's left is -x. He turns the way a body turns: he looks first, his
 * shoulders follow, his weight shifts and he takes two short pivot steps, one foot planted each
 * time (main.ts solves his hips and legs for those feet). Then he walks on to the left, his
 * walking clip sampled by the distance, so his feet never slide. The same progress on the way up
 * plays it back: he walks back in and turns to face us.
 */

import { BASE } from './stops';

/** His heading out of the frame: the screen's left. */
export const HEADING = -Math.PI / 2;
/** The step's clock (s): the turn, the cut to the launch, the whole step (its autopilot). */
export const TURN_S = 0.4;
export const CUT_S = 1.7;
export const ALL_S = 1.95;
/** His walking speed (m/s) and how long he takes to get to it (s). */
const SPEED = 2.7;
const RAMP_S = 0.15;
/** How high a swinging foot is lifted (m). */
const LIFT_M = 0.06;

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
  /** How far he has turned, 0 to 1. */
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
  { from: 0.06, to: 0.24, share: 0.55 },
  { from: 0.25, to: 0.43, share: 1 },
] as const;

const rot = (ry: number, p: readonly [number, number]): [number, number] => [
  p[0] * Math.cos(ry) + p[1] * Math.sin(ry),
  -p[0] * Math.sin(ry) + p[1] * Math.cos(ry),
];

/** His pose at `p` (0 on his spot, 1 at the lip), standing turned `rest` radians at first. */
export function walkPose(p: number, rest: number, stance: Stance = STANCE): WalkPose {
  const turnBy = Math.atan2(Math.sin(HEADING - rest), Math.cos(HEADING - rest));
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

  // Then the walk to the left, getting going and on out of the frame.
  const x = Math.max(0, t - TURN_S);
  const dist = x < RAMP_S ? (SPEED * x * x) / (2 * RAMP_S) : SPEED * (x - RAMP_S / 2);
  const walking = Math.min(1, x / RAMP_S);
  // His legs leave the planted feet to the clip as he gets going.
  const hold = 1 - smoothIn(TURN_S, TURN_S + RAMP_S, t);

  // His weight goes over the foot that holds before each step, and back between them.
  const lean = (from: number, to: number): number =>
    smoothIn(from - 0.06, from, t) * (1 - smoothIn(to - 0.04, to + 0.03, t));
  const side = (k: 'left' | 'right'): number => (k === 'left' ? 1 : -1);
  const first = STEPS[0];
  const second = STEPS[1];
  const weight =
    side(firstHold) * lean(first.from, first.to) - side(firstHold) * lean(second.from, second.to);

  return {
    ry,
    dx: d[0] + Math.sin(HEADING) * dist,
    dz: d[1] + Math.cos(HEADING) * dist,
    dist,
    turned: Math.min(1, Math.abs((ry - rest) / (turnBy || 1))),
    stride: walking,
    look: smoothIn(0, 0.22, t),
    chest: smoothIn(0.045, 0.28, t),
    weight,
    feet: { ...feet, hold: p > 0 ? hold : 0 },
  };
}

/** How long the step takes when he catches up with the scroll (ms): the autopilot's. */
export const CATCH_UP_MS = ALL_S * 1000;

/**
 * Where the scene is shown after `ms` more of catching up, from `shown` towards the scroll's
 * `target` (both the scene's progress): his walk at the autopilot's pace, never past the
 * scroll. Past the base nothing more is played late: the picture is where the scroll is.
 */
export function catchUp(shown: number, target: number, ms: number): number {
  const next = shown + (Math.max(0, ms) / CATCH_UP_MS) * BASE;
  return next >= BASE ? target : Math.min(target, next);
}

/**
 * How long he holds the plate's pose once his first frame is drawn: the painting's fade in over
 * the plate (Start.astro, its canvas's 0.6 s transition) and a few frames to spare, so the
 * plate is gone before he moves. Only then does he turn to catch up with the scroll.
 */
export const HANDOFF_MS = 750;
