/**
 * The Start from the lip of the plateau to the lift-off (issue #48, keyframes 04, 05 and 05b):
 * what each layer of the picture does at each point of the scene's progress. Pure, no DOM and no
 * three.js: src/start/main.ts draws it, src/scenes/start/controller.ts places the ember.
 *
 * Four steps, one gesture each (stops.ts):
 * - 0 to A, the walk: he turns to the tower and walks to the lip (walk.ts). The painting holds.
 * - A to B, the path: the lens stays high, behind him, and tilts down. The ground under his feet
 *   rises from below (the path layer) while the painted plateau gives way to the coast at night,
 *   the two anchored on the launch base, the seam under the grass. He walks down the path and
 *   gets small (keyframe 04).
 * - B to C, boarding: his last steps up the path shrink until the bush on its right edge covers
 *   his boots, then his helmet. Only then does the lens close on the base (keyframe 05 without
 *   the flame): the path leaves at the bottom, the dusk's amber goes to the night's blue.
 * - C to D, lift-off: the core lights, the steam opens to both sides, the broken reflection runs
 *   down the water to the wet sand; only then does the rocket rise, its nose high in the sky.
 * - D to the Earth (the flight out, `out`): the lens tilts up after it, steam and beach leave at
 *   the bottom, the flame becomes an amber point among the stars and that point ends on the ring
 *   ship's drive, where the Earth departure's first picture has it (src/scenes/earth/frame.ts).
 *
 * Everything is a function of the progress: the same point shows the same picture going down or
 * coming back up, and nothing runs on a clock of its own.
 */
import { BOARD, EDGE, LIFT, PATH, START_AUTOPILOT } from './stops';
import { rampedRun, stepTime } from './walk';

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
  /** The path layer (alpha): its size, and the height it takes on the screen, from the bottom. */
  path: { w: number; h: number; screen: number };
  /**
   * The trail through the path layer, from where his feet are at B to the crest where the bush
   * on its right edge takes him (local px). He walks it from B to C.
   */
  trail: readonly Pt[];
  /** The bush: path pixels right of this local x are drawn over him (its right edge only). */
  bush: number;
  /** His height at B, a share of the screen's height. */
  heroB: number;
  /** The coast plate (opaque), cover-fitted at C. */
  coast: { w: number; h: number };
  /** The launch pad's bottom centre on the coast plate, and its height there (coast px). */
  pad: { x: number; y: number; h: number };
  /** The pad's size (px of pad.webp) and the share of it the rocket stands on. */
  padImg: { w: number; h: number };
  /** At B the lens is wider: the coast's scale against C, and where the base sits (screen). */
  zoomB: number;
  baseB: Pt;
  /** At C and D, where the base sits (a share of the screen). */
  baseC: Pt;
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

/** Keyframes 04 and 05, desktop: the base right of centre, the path at the lower left. */
export const WIDE: Shot = {
  path: { w: 1600, h: 640, screen: 0.71 },
  trail: [
    [535, 523],
    [575, 490],
    [623, 470],
    [700, 452],
    [784, 440],
  ],
  bush: 700,
  heroB: 0.3,
  coast: { w: 1920, h: 1080 },
  pad: { x: 1305.6, y: 586.4, h: 232.2 },
  padImg: { w: 768, h: 512 },
  zoomB: 0.92,
  baseB: [0.74, 0.54],
  baseC: [0.68, 0.543],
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

/** Keyframes 04 and 05, phone: the base over his helmet, sky above it. */
export const TALL: Shot = {
  path: { w: 900, h: 960, screen: 0.54 },
  trail: [
    [505, 853],
    [447, 810],
    [523, 770],
    [542, 730],
    [631, 690],
    [716, 670],
    [807, 650],
    [864, 628],
  ],
  bush: 600,
  heroB: 0.2,
  coast: { w: 1080, h: 1920 },
  pad: { x: 691.2, y: 1096.3, h: 266.9 },
  padImg: { w: 768, h: 512 },
  zoomB: 1,
  baseB: [0.5, 0.571],
  baseC: [0.64, 0.571],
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

/** Where the traveller stands at A, as the painting draws him (screen px). */
export interface HeroAt {
  /** His feet. */
  feet: Pt;
  /** His height (px). */
  h: number;
}

/** Where the painted plateau's launch base is, as the painting draws it (screen px). */
export interface Screen {
  w: number;
  h: number;
  /** The traveller at A. */
  hero: HeroAt;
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
  /** His walk to the lip, 0 to 1 (walk.ts). */
  walk: number;
  /** Metres walked past the lip, for his walking clip (and its weight over the breath). */
  further: number;
  stride: number;
  /**
   * The painted plateau: how far its base moves (px), how much it is scaled about it (the lens
   * closing on the coast from B to C carries the sky too), and how much of its land shows.
   */
  plate: { dx: number; dy: number; k: number; a: number };
  /**
   * The plateau's sky behind the coast (Astra, 15/12/2026): its land above the coast's horizon
   * gives way to its own sky (0 to 1), and the dusk dims to the night (1 the dusk, 0 the night).
   */
  skyOnly: number;
  dusk: number;
  /** The sea's horizon of the coast on the screen (px). */
  horizon: number;
  /**
   * The coast comes in from the near slope up to the horizon, under a mist (A to B): the screen
   * line it has reached (px, y), 0 to 1 of the way, and the mist on it.
   */
  front: number;
  reveal: number;
  mist: number;
  /** The ledge under his feet and the plateau's foreground, 0 to 1. */
  ledge: number;
  fg: number;
  /** The coast plate, and how warm it is (1 the dusk's amber, 0 the night). */
  coast: Place & { a: number };
  warm: number;
  /** The path layer, and how much of it shows. */
  path: Place & { a: number };
  /** The bush's edge on the screen (px): path pixels right of it cover him. -1: none. */
  bush: number;
  /**
   * The traveller: his feet on the screen and his scale against A, how much of him shows. At A
   * he is where the painting draws him (k 1, feet at A).
   */
  hero: { feet: Pt; k: number; a: number };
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
   * The lift-off's clock (s, from C), the progress read as time: the steam's volumes grow and
   * curl with it, and play back on the way up.
   */
  clock: number;
  /** The camera's sideways move from C to D, 0 to 1 (the base moves 1% of the screen). */
  dolly: number;
  /** The lens tilting up after the rocket, 0 to 1 (D to the Earth). */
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

/** The path layer at B: on the bottom of the screen, the trail's first point under his feet. */
export function pathAt(sh: Shot, w: number, h: number, feetX: number): Place {
  const s = (sh.path.screen * h) / sh.path.h;
  const [tx] = sh.trail[0] ?? [0, 0];
  const x = Math.min(0, Math.max(w - sh.path.w * s, feetX * w - tx * s));
  return { x, y: h - sh.path.h * s, s };
}

/** A point along the trail, 0 (B) to 1 (the crest), by length. */
export function along(trail: readonly Pt[], t: number): Pt {
  const seg: number[] = [];
  let total = 0;
  for (let i = 1; i < trail.length; i++) {
    const a = trail[i - 1] ?? [0, 0];
    const b = trail[i] ?? a;
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    seg.push(d);
    total += d;
  }
  let left = clamp01(t) * total;
  for (let i = 1; i < trail.length; i++) {
    const a = trail[i - 1] ?? [0, 0];
    const b = trail[i] ?? a;
    const d = seg[i - 1] ?? 0;
    if (left <= d || i === trail.length - 1) {
      const k = d > 0 ? Math.min(1, left / d) : 0;
      return [mix(a[0], b[0], k), mix(a[1], b[1], k)];
    }
    left -= d;
  }
  return trail[0] ?? [0, 0];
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

/** How far past the lip he walks down to B, and on to the crest (m), for his clip. */
const DOWN_M = 3.4;
const CREST_M = 1.8;
/** Each step's length (s), as the autopilot plays it, and the ramps at its ends. */
const [, PATH_MS, BOARD_MS, LIFT_MS] = START_AUTOPILOT.map((a) => a.ms);
const PATH_S = (PATH_MS ?? 3600) / 1000;
const BOARD_S = (BOARD_MS ?? 3200) / 1000;
export const LIFT_S = (LIFT_MS ?? 3000) / 1000;
const RAMP_S = 0.2;
/** Share of boarding's time he walks (the rest is the lens closing on the base). */
const CREST_SHARE = 0.6;

/**
 * The picture at the scene's progress `p` and, past D, `out` into the flight to the Earth (0 to
 * 1; the Start is gone at its middle).
 */
export function launchFrame(
  p: number,
  out: number,
  sc: Screen,
  drive: DriveAt,
  sh: Shot = shotFor(sc.w / sc.h),
): LaunchFrame {
  const { w, h } = sc;
  const walk = clamp01(p / EDGE);
  const d = clamp01((p - EDGE) / (PATH - EDGE));
  const c = clamp01((p - PATH) / (BOARD - PATH));
  const g = clamp01((p - BOARD) / (LIFT - BOARD));
  const o = p >= LIFT ? clamp01(out) : 0;
  // Each step read as the time the autopilot has played of it (s): his steps, the volumes.
  const down = rampedRun(stepTime(d) * PATH_S, PATH_S, RAMP_S);
  const ct = stepTime(c);
  const crest = rampedRun(ct * BOARD_S, BOARD_S * CREST_SHARE, RAMP_S);
  const gt = stepTime(g);

  // The coast at B, at C, and the lens closing between (once he is out of sight).
  const atB = coastAt(sh, w, h, sh.baseB, sh.zoomB);
  const atC = coastAt(sh, w, h, sh.baseC, 1);
  const lens = smooth(0.62, 1, ct);
  const padB: Pt = [atB.x + sh.pad.x * atB.s, atB.y + sh.pad.y * atB.s];

  // A to B: the lens tilts down. The painting slides so its base meets the coast's (where the
  // seam is anchored); the coast comes with it, so both move as one world.
  const tilt = smooth(0.2, 0.85, d);
  const shift: Pt = [padB[0] - sc.base[0], padB[1] - sc.base[1]];
  // The painting's bottom edge must never show: the path is up before the tilt begins, and
  // covers what the painting leaves.
  const rise = smooth(0, 0.4, d);
  const lag = (1 - tilt) * -1;

  // The coast: from B to C by the lens, down and out as the lens tilts up after the rocket.
  const depart = smooth(0, 0.5, o);
  const k = mix(1, 0, lens);
  const coastS = mix(atC.s, atB.s, k);
  const coastX = mix(atC.x, atB.x, k);
  const coastY = mix(atC.y, atB.y, k) + shift[1] * lag + depart * h * DEPART_DROP;
  const coast = {
    x: coastX + shift[0] * lag,
    y: coastY,
    s: coastS,
    a: d > 0 ? 1 : 0,
  };
  // The coast comes in from the near slope to the horizon (10% to 90% of A to B), under a mist;
  // the plateau's land goes where it comes. The pad comes with the coast, in the same mask, where
  // the plateau's painted base was: one base at a time.
  const reveal = smooth(0.1, 0.9, d);
  const horizon = coast.y + sh.horizon * coast.s;
  // Past the horizon the front goes on to the top: the hills above it, the towers and the
  // rocket come in with the rest of the coast, as the plateau's painted base goes.
  const front = mix(h * 1.04, -h * 0.12, reveal);
  const mist = reveal > 0 && reveal < 1 ? Math.sin(Math.PI * reveal) : 0;
  const padIn = d > 0 ? 1 : 0;
  // The plateau keeps its base on the coast's (the same point on the screen from A to C), and
  // from B to C it closes in with the coast's lens.
  const padNow: Pt = [coast.x + sh.pad.x * coast.s, coast.y + sh.pad.y * coast.s];
  const plate = {
    dx: padNow[0] - sc.base[0],
    dy: padNow[1] - sc.base[1],
    k: coast.s / atB.s,
    a: 1 - reveal,
  };

  // The path: up from below (A to B), down and out as the lens closes (B to C).
  const pathB = pathAt(sh, w, h, sh === TALL ? 0.5 : 0.34);
  const pathH = sh.path.h * pathB.s;
  const pathY = pathB.y + (1 - rise) * pathH + smooth(0.62, 0.95, ct) * pathH * 1.1;
  const path = { x: pathB.x, y: pathY, s: pathB.s, a: 1 - smooth(0.85, 1, ct) };

  // The traveller: from the painting's A down the path to B, up the trail to the crest, down
  // behind the bush.
  const toScreen = (q: Pt): Pt => [path.x + q[0] * path.s, path.y + q[1] * path.s];
  const heroBh = sh.heroB * h;
  const kB = heroBh / Math.max(1, sc.hero.h);
  // Where he is along the way is the distance his clip has walked: his feet never slide. Down
  // the path at a steady pace between two short ramps, then up the trail to the crest, where he
  // sinks behind the bush: the boots go first, then the helmet.
  const walkDown = down.at;
  const up = crest.at;
  const sink = smooth(0.55, 1, crest.at);
  const onTrail = toScreen(along(sh.trail, up));
  const kTrail = kB * mix(1, 0.3, up);
  let feet: Pt;
  let heroK: number;
  if (c <= 0) {
    // Geometric in between: a figure walking away shrinks by distance, not by steps.
    heroK = Math.pow(kB, walkDown);
    feet = [mix(sc.hero.feet[0], onTrail[0], walkDown), mix(sc.hero.feet[1], onTrail[1], walkDown)];
  } else {
    heroK = kTrail;
    feet = [onTrail[0], onTrail[1] + sink * heroBh * 0.3 * 1.15];
  }
  const hero = { feet, k: heroK, a: ct > CREST_SHARE + 0.02 ? 0 : 1 };
  const bush = c > 0 ? path.x + sh.bush * path.s : -1;

  // The pad and the rocket, on the coast.
  const padS = (sh.pad.h * coast.s) / sh.padImg.h;
  const padX = coast.x + sh.pad.x * coast.s;
  const padY = coast.y + sh.pad.y * coast.s;
  const padH = sh.padImg.h * padS;
  const pad = {
    x: padX - (sh.padImg.w * padS) / 2,
    y: padY - padH,
    s: padS,
    a: padIn,
  };
  const rocketH = padH * 0.92;
  const engineRest = padY - padH + padH * 0.88;
  // At D the nose is at `nose` of the screen, measured on the coast at C.
  const padHC = sh.pad.h * atC.s;
  const restNoseC = atC.y + sh.pad.y * atC.s - padHC + padHC * 0.88 - padHC * 0.92;
  const climbC = restNoseC - sh.nose * h;
  // From 42% of the lift-off, a steady acceleration from rest to the nose's height at D.
  const lift = clamp01((gt - 0.42) / 0.58);
  const climb = climbC * lift * lift * (coast.s / atC.s);
  // Past D the rocket goes on climbing and shrinks to a point as the lens tilts after it.
  const after = depart;
  const engine = engineRest - climb - after * h * 0.6;
  const rocket = {
    x: padX,
    engine,
    h: rocketH * mix(1, 0.08, after),
    a: padIn * (1 - smooth(0.06, JET_OUT[1] + 0.04, o)),
  };

  // One engine light at a time. Leaving D the jet and its halo go out while the ember comes up
  // on the nozzle, in the same place; only once the jet is gone does the ember leave the
  // nozzle for the ring ship's drive.
  const ignite = smooth(0, 0.2, gt) * (1 - smooth(JET_OUT[0], JET_OUT[1], o));
  const ember = emberAt(o, [padX, engine], drive(w, h));

  // The reflection, from the pad's foot down the water, never past the near shore.
  const reflect = smooth(0.1, 0.5, gt) * (1 - smooth(JET_OUT[0], JET_OUT[1], o));
  const shore = coast.y + sh.shore * coast.s;
  const reflTop = padY + padH * 0.06;
  const reflection = { top: reflTop, bottom: reflTop + reflect * Math.max(0, shore - reflTop) };

  return {
    walk,
    further: DOWN_M * walkDown + CREST_M * up,
    // His walking clip's weight goes with his speed: it fades as he slows to a stop.
    stride: c > 0 ? (ct < CREST_SHARE ? crest.speed : 0) : d > 0 ? down.speed : 0,
    plate,
    skyOnly: smooth(0.45, 0.9, d),
    dusk: mix(mix(1, 0.55, smooth(0.3, 1, d)), 0, smooth(0, 0.8, ct)),
    horizon,
    front,
    reveal,
    mist,
    ledge: 1 - smooth(0.08, 0.4, d),
    fg: 1 - smooth(0.2, 0.6, d),
    coast,
    warm: mix(mix(1, 0.45, smooth(0.6, 1, d)), 0, smooth(0, 0.8, ct)),
    path,
    bush,
    hero,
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

/** The share of the screen covered by nothing at all (the painting's edge, the coast's): tests. */
export function uncovered(f: LaunchFrame, sc: Screen, sh: Shot): number {
  const { h } = sc;
  // The painting covers down to h + below (moved by dy); the coast its own box (and the sky
  // above it is drawn); the path's opaque part starts 30% down its height (wide) or 39% (tall).
  const plateBottom = f.plate.a > 0.01 ? h + sc.below + f.plate.dy : -Infinity;
  const coastBottom = f.coast.a > 0.99 ? f.coast.y + sh.coast.h * f.coast.s : -Infinity;
  const opaque = sh === TALL ? 0.39 : 0.3;
  const pathTop = f.path.a > 0.99 ? f.path.y + sh.path.h * f.path.s * opaque : Infinity;
  const covered = Math.max(plateBottom, coastBottom);
  return Math.max(0, Math.min(h, pathTop) - covered) / h;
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
  const sc: Screen = { w: sw, h: sh, hero: { feet: [0, 0], h: 1 }, base: [0, 0], below: 0 };
  const f = launchFrame(LIFT, 0, sc, () => [0, 0]);
  const k = Math.max(w / sw, h / sh);
  return [(w - sw * k) / 2 + f.rocket.x * k, (h - sh * k) / 2 + f.rocket.engine * k];
}
