/**
 * The Start after the character select (Elias, 15/12/2026): he walks out of the frame
 * (walk.ts), the picture cuts to the launch base at night, and the next gesture lifts off
 * (keyframes 03 and 05). What each layer of the launch does at each point of the scene's
 * progress. Pure, no DOM and no three.js: src/start/main.ts draws it, src/scenes/start/controller.ts
 * places the ember.
 *
 * - 0 to BASE: the character picked. He turns to his left and walks out; once he is gone the
 *   picture dips to black for a moment and opens on the base, the rocket on its pad, no flame.
 * - BASE to LIFT, lift-off: the camera slides a little sideways, the core lights, the steam
 *   opens, the reflection runs down the water; the rocket climbs to its nose high in the sky.
 * - LIFT to the Earth (the flight out, `out`): the lens tilts up after the rocket, the flame
 *   becomes an amber point among the stars and ends on the ring ship's drive, where the Earth
 *   departure's first picture has it (src/scenes/earth/frame.ts).
 *
 * Everything is a function of the progress: the same point shows the same picture going down or
 * coming back up, and nothing runs on a clock of its own.
 */
import { BASE, LIFT, START_AUTOPILOT } from './stops';
import { ALL_S, stepTime } from './walk';

/** A point on the screen in px, y down. */
export type Pt = readonly [number, number];

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
/** 0 before a, 1 after b, smooth between. */
export const smooth = (a: number, b: number, x: number): number => {
  const k = clamp01((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;

/**
 * One shape of screen. Image coordinates are the asset's own pixels (Astra's handoff of
 * 14/12/2026, reference/handoff/2026-12-14-lancamento/assets/INDEX.md), from the top left.
 */
export interface Shot {
  /** The coast plate (opaque), cover-fitted at the base. */
  coast: { w: number; h: number };
  /** The launch pad's bottom centre on the coast plate, and its height there (coast px). */
  pad: { x: number; y: number; h: number };
  /** The pad's size (px of pad.webp) and the share of it the rocket stands on. */
  padImg: { w: number; h: number };
  /**
   * How much the plateau's sky behind the coast is scaled about its base, against the plateau's
   * own frame: its clouds sit over the coast as they did when the lens closed on it.
   */
  skyK: number;
  /**
   * When the picture cuts to the base (s into the step, walk.ts): once he is out of the frame.
   * On a phone he stands near its left edge, so he is gone sooner.
   */
  cut: number;
  /** At the base and at lift-off, where the base sits (a share of the screen). */
  baseC: Pt;
  /**
   * How close the cut opens on the base (the lens over its cover scale): what he was looking at,
   * the lit pad, near (Astra's coastal night, 15/12/2026). It opens out to the whole coast over
   * the first part of the lift-off, before the rocket climbs (CLOSE_OUT).
   */
  close: number;
  /** At D, the rocket's nose (a share of the screen's height). */
  nose: number;
  /**
   * The near shore under the pad (coast px, y): where the water and the wet sand end. The
   * reflection never runs past it, onto the dry beach or the leaves in front.
   */
  shore: number;
  /** The sea's horizon on the coast plate (coast px, y). */
  horizon: number;
  /**
   * The line of the land against the sky on the coast plate (coast px, left to right): the
   * hills, then the sea's horizon. Above it the coast is cut out and the plateau's sky shows.
   */
  ridge: readonly Pt[];
}

/** Keyframes 03 and 05, desktop: the base right of centre. */
export const WIDE: Shot = {
  coast: { w: 1920, h: 1080 },
  pad: { x: 1305.6, y: 586.4, h: 232.2 },
  padImg: { w: 768, h: 512 },
  skyK: 1 / 0.92,
  cut: 1.2,
  baseC: [0.68, 0.543],
  close: 1.45,
  nose: 0.12,
  shore: 990,
  horizon: 514,
  ridge: [
    [0, 412],
    [96, 415],
    [120, 424],
    [216, 428],
    [264, 434],
    [312, 445],
    [384, 466],
    [480, 473],
    [552, 486],
    [648, 494],
    [696, 501],
    [740, 514],
    [1920, 514],
  ],
};

/** Keyframes 03 and 05, phone: the base low, sky above it. */
export const TALL: Shot = {
  coast: { w: 1080, h: 1920 },
  pad: { x: 691.2, y: 1096.3, h: 266.9 },
  padImg: { w: 768, h: 512 },
  skyK: 1,
  cut: 0.95,
  baseC: [0.64, 0.571],
  close: 1.3,
  nose: 0.25,
  shore: 1400,
  horizon: 1045,
  ridge: [
    [0, 982],
    [120, 990],
    [168, 999],
    [216, 1017],
    [288, 1023],
    [336, 1034],
    [384, 1050],
    [440, 1046],
    [1080, 1045],
  ],
};

/** A phone held upright takes the tall shot, as the painting does (main.ts, resize). */
export const shotFor = (aspect: number): Shot => (aspect < 0.8 ? TALL : WIDE);

/** Where the painted plateau's launch base is, as the painting draws it (screen px). */
export interface Screen {
  w: number;
  h: number;
  /** The painting's launch base, untilted. */
  base: Pt;
  /** How far the painting reaches below the screen (px): its overscan. */
  below: number;
}

/** A layer placed on the screen: its top left and its scale (screen px per image px). */
export interface Place {
  x: number;
  y: number;
  s: number;
}

export interface LaunchFrame {
  /** His step out of the frame, 0 to 1 of 0 to BASE (walk.ts). */
  walk: number;
  /** The launch is on the screen: past the cut. Before it, the plateau and him. */
  on: boolean;
  /** The dip to black at the cut, 0 to 1. */
  dip: number;
  /**
   * The painted plateau behind the coast (its sky): how far its base moves (px), and how much it
   * is scaled about it.
   */
  plate: { dx: number; dy: number; k: number };
  /** The dusk dims to the night behind the base (1 the dusk, 0 the night). */
  dusk: number;
  /** The sea's horizon of the coast on the screen (px). */
  horizon: number;
  /** The plateau's foreground and the ledge under his feet, 0 to 1. */
  fg: number;
  ledge: number;
  /** The coast plate. */
  coast: Place;
  /** The pad (its top left and scale) and the rocket on it. */
  pad: Place & { a: number };
  rocket: { x: number; engine: number; h: number; a: number };
  /**
   * The reflection on the water, top and bottom on the screen (px): from the pad's foot down
   * to the near shore at most.
   */
  reflection: { top: number; bottom: number };
  /** The engines, 0 to 1: the core, the steam, the reflection on the water, the climb. */
  ignite: number;
  steam: number;
  reflect: number;
  lift: number;
  /**
   * The lift-off's clock (s, from the base), the progress read as time: the steam's volumes grow
   * and curl with it, and play back on the way up.
   */
  clock: number;
  /** The camera's sideways move during the lift-off, 0 to 1 (the base moves 1% of the screen). */
  dolly: number;
  /** The lens tilting up after the rocket, 0 to 1 (LIFT to the Earth). */
  depart: number;
  /** The ember: the flame as a point among the stars, on the screen (px), and how bright. */
  ember: { x: number; y: number; a: number };
}

/** The coast plate's cover scale on this screen. */
const cover = (sh: Shot, w: number, h: number): number => Math.max(w / sh.coast.w, h / sh.coast.h);

/**
 * The coast placed with the base at `base` (a share of the screen) and the lens `zoom` times its
 * cover scale, then kept over the screen sideways and at the bottom (the sky above it goes on).
 */
export function coastAt(sh: Shot, w: number, h: number, base: Pt, zoom: number): Place {
  const s = cover(sh, w, h) * zoom;
  let x = base[0] * w - sh.pad.x * s;
  let y = base[1] * h - sh.pad.y * s;
  x = Math.min(0, Math.max(w - sh.coast.w * s, x));
  y = Math.max(h - sh.coast.h * s, y);
  return { x, y, s };
}

/** The ring ship's drive on the Earth departure's first picture (frame.ts, `driveAt`). */
export type DriveAt = (w: number, h: number) => Pt;

/**
 * Into orbit (the flight's share, `out`): the jet goes out over JET_OUT while the ember comes up
 * on the nozzle; the ember leaves the nozzle over EMBER_GO, once the jet is gone.
 */
export const JET_OUT = [0.02, 0.12] as const;
export const EMBER_GO = [0.14, 0.38] as const;
/**
 * How far the coast sinks as the lens tilts up after the rocket (a share of the screen's
 * height, by the middle of the flight). Not all of it: a picture of empty sky, frozen as the
 * scene's last frame, would show on the way back.
 */
export const DEPART_DROP = 0.35;

/** Over this share of the lift-off the lens opens from the close shot to the whole coast. */
export const CLOSE_OUT = [0, 0.4] as const;

/** The lift-off's length (s), as the autopilot plays it. */
export const LIFT_S = (START_AUTOPILOT[1].ms ?? 3000) / 1000;
/** The dip to black around the cut (s, on the step's clock): out, then in. */
const DIP_OUT = 0.14;
const DIP_IN = 0.16;

/** The progress (0 to BASE) at `t` seconds into the step to the base. */
const progressAt = (t: number): number => {
  const k = Math.min(1, Math.max(0, t / ALL_S));
  return BASE * k * k * (3 - 2 * k);
};
/**
 * The last progress the picture can show without the launch's layers: just before the dip, the
 * plateau with him gone (main.ts holds it there while they load).
 */
export const holdFor = (sh: Shot): number => progressAt(sh.cut - DIP_OUT);

/**
 * The picture at the scene's progress `p` and, past LIFT, `out` into the flight to the Earth (0
 * to 1; the Start is gone at its middle).
 */
export function launchFrame(
  p: number,
  out: number,
  sc: Screen,
  drive: DriveAt,
  sh: Shot = shotFor(sc.w / sc.h),
): LaunchFrame {
  const { w, h } = sc;
  const walk = clamp01(p / BASE);
  const t = stepTime(walk) * ALL_S;
  const on = t >= sh.cut;
  const dip = on ? 1 - smooth(sh.cut, sh.cut + DIP_IN, t) : smooth(sh.cut - DIP_OUT, sh.cut, t);
  const g = clamp01((p - BASE) / (LIFT - BASE));
  const o = p >= LIFT ? clamp01(out) : 0;
  const gt = stepTime(g);

  // The coast at the base, close on the pad at the cut, opening out as the engines light; then
  // down and out as the lens tilts up after the rocket.
  const zoom = mix(sh.close, 1, smooth(CLOSE_OUT[0], CLOSE_OUT[1], gt));
  const atC = coastAt(sh, w, h, sh.baseC, zoom);
  const depart = smooth(0, 0.5, o);
  const coast = { x: atC.x, y: atC.y + depart * h * DEPART_DROP, s: atC.s };
  const horizon = coast.y + sh.horizon * coast.s;
  // The plateau behind it, its base on the coast's base: only its sky shows.
  const padNow: Pt = [coast.x + sh.pad.x * coast.s, coast.y + sh.pad.y * coast.s];
  const plate = { dx: padNow[0] - sc.base[0], dy: padNow[1] - sc.base[1], k: sh.skyK * zoom };

  // The pad and the rocket, on the coast.
  const padS = (sh.pad.h * coast.s) / sh.padImg.h;
  const padX = coast.x + sh.pad.x * coast.s;
  const padY = coast.y + sh.pad.y * coast.s;
  const padH = sh.padImg.h * padS;
  const pad = { x: padX - (sh.padImg.w * padS) / 2, y: padY - padH, s: padS, a: on ? 1 : 0 };
  const rocketH = padH * 0.92;
  const engineRest = padY - padH + padH * 0.88;
  // At LIFT the nose is at `nose` of the screen.
  const restNose = engineRest - rocketH;
  const climbC = restNose - depart * h * DEPART_DROP - sh.nose * h;
  // From 42% of the lift-off, a steady acceleration from rest to the nose's height at LIFT.
  const lift = clamp01((gt - 0.42) / 0.58);
  const climb = climbC * lift * lift;
  // Past LIFT the rocket goes on climbing and shrinks to a point as the lens tilts after it.
  const engine = engineRest - climb - depart * h * 0.6;
  const rocket = {
    x: padX,
    engine,
    h: rocketH * mix(1, 0.08, depart),
    a: (on ? 1 : 0) * (1 - smooth(0.06, JET_OUT[1] + 0.04, o)),
  };

  // One engine light at a time. Leaving LIFT the jet goes out while the ember comes up on the
  // nozzle, in the same place; only once the jet is gone does the ember leave the nozzle for
  // the ring ship's drive.
  const ignite = smooth(0, 0.2, gt) * (1 - smooth(JET_OUT[0], JET_OUT[1], o));
  const ember = emberAt(o, [padX, engine], drive(w, h));

  // The reflection, from the pad's foot down the water, never past the near shore.
  const reflect = smooth(0.1, 0.5, gt) * (1 - smooth(JET_OUT[0], JET_OUT[1], o));
  const shore = coast.y + sh.shore * coast.s;
  const reflTop = padY + padH * 0.06;
  const reflection = { top: reflTop, bottom: reflTop + reflect * Math.max(0, shore - reflTop) };

  return {
    walk,
    on,
    dip,
    plate,
    dusk: on ? 0 : 1,
    horizon,
    fg: on ? 0 : 1,
    ledge: on ? 0 : 1,
    coast,
    pad,
    rocket,
    reflection,
    ignite,
    steam: smooth(0.1, 0.3, gt),
    reflect,
    lift,
    clock: gt * LIFT_S + o * 2,
    dolly: smooth(0, 1, gt),
    depart,
    ember,
  };
}

/**
 * The ember at `out` into the flight to the Earth: on the nozzle `from` while the jet goes out
 * (JET_OUT), then on its way to the ring ship's drive `to` (EMBER_GO), gone at the middle of the
 * flight, where the ship's own drive has its glow.
 */
export function emberAt(out: number, from: Pt, to: Pt): { x: number; y: number; a: number } {
  const o = clamp01(out);
  const go = smooth(EMBER_GO[0], EMBER_GO[1], o);
  return {
    x: mix(from[0], to[0], go),
    y: mix(from[1], to[1], go),
    a: smooth(0, JET_OUT[1], o) * (1 - smooth(0.42, 0.5, o)),
  };
}

/** The stills' own frames (scripts/start-stills.mjs): 1600 by 900, or 900 by 1600. */
export const STILL_WIDE: Pt = [1600, 900];
export const STILL_TALL: Pt = [900, 1600];

/**
 * Where the nozzle is in still D as the page shows it on a screen `w` by `h`: the still is the
 * picture at D in its own frame, cover-fitted and centred (Start.astro), so its crop is not the
 * live picture's. The tall still for a screen at most 4:5, as the CSS picks it.
 */
export function stillNozzle(w: number, h: number): Pt {
  const [sw, sh] = w / h <= 0.8 ? STILL_TALL : STILL_WIDE;
  const sc: Screen = { w: sw, h: sh, base: [0, 0], below: 0 };
  const f = launchFrame(LIFT, 0, sc, () => [0, 0]);
  const k = Math.max(w / sw, h / sh);
  return [(w - sw * k) / 2 + f.rocket.x * k, (h - sh * k) / 2 + f.rocket.engine * k];
}
