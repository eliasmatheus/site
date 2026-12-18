/**
 * Long Exposure: the path of the flight and the mood along it. Pure data and sampling, no three.js
 * scene objects, so the same numbers drive the astronaut, the camera, the trail and the interface.
 *
 * One number drives everything: the scroll position `s`, 0 to 1. Stops sit at fixed `s`; between
 * two stops the flight eases, slow at each stop and fast in the middle, so a stop reads as a
 * place and the space between as a flight.
 *
 * World: metres, y up, the sea at y 0, the land towards -z.
 */

export type Vec3 = readonly [number, number, number];

/** How a stretch of the flight looks and sounds. Every knot may set any of these. */
export interface Mood {
  /** Tone-mapping exposure. */
  exposure: number;
  /** Colour saturation of the final image: 0 is black and white. */
  sat: number;
  /** Exponential fog density, and its colour (linear RGB 0 to 1). */
  fog: number;
  fogColor: Vec3;
  /** The helmet lamps, 0 (off) to 1 (full); above 1 is the click's flash. */
  lamp: number;
  /** Stars and Milky Way, 0 to 1. */
  stars: number;
  /** Bloom strength. */
  bloom: number;
  /** Film grain, 0 to 1. */
  grain: number;
  /** How far the light has turned to colour: 0 white, 1 full spectrum (trail and lamp). */
  colour: number;
  /** The exposure meter in the viewfinder, in EV (-3 to 3). */
  ev: number;
  /** How much the astronaut flies (0 stands, 1 flies). */
  fly: number;
  /** Camera vertical field of view, degrees (landscape). */
  fov: number;
  /** The sea's sound and glitter, 0 to 1. */
  sea: number;
  /** The cloud layers' opacity, 0 to 1. */
  clouds: number;
}

export interface Knot {
  /** Where the astronaut's waist is. */
  at: Vec3;
  /** Where the camera is, relative to him. */
  cam: Vec3;
  /** Where the camera looks, relative to him. */
  look: Vec3;
  /** The same two for a tall (portrait) screen, where they differ. */
  camTall?: Vec3;
  lookTall?: Vec3;
  mood?: Partial<Mood>;
}

const BASE: Mood = {
  exposure: 1,
  sat: 0.3,
  fog: 0.012,
  fogColor: [0.012, 0.016, 0.026],
  lamp: 1,
  stars: 0.55,
  bloom: 0.9,
  grain: 0.55,
  colour: 0,
  ev: -1.7,
  fly: 0,
  fov: 38,
  sea: 1,
  clouds: 0,
};

/**
 * The flight. Knot 0 is the opening on the rock; the stops (below) name the knots where the
 * story pauses. Camera and look offsets are relative to the astronaut, so a knot can be moved
 * without re-aiming the camera.
 */
export const KNOTS: readonly Knot[] = [
  // 0 · The opening: on a rock at the water, his back to us, the dark bay and the coast ahead.
  {
    at: [0, 1.95, 0],
    cam: [-1.7, 0.05, 5.6],
    look: [-2.3, 0.9, -10],
    camTall: [-0.5, 0.15, 6.4],
    lookTall: [-0.3, 0.8, -10],
    mood: { fly: 0, fov: 36 },
  },
  // 1 · He lifts off the rock.
  {
    at: [0.2, 3.6, -7],
    cam: [2.4, 0.6, 6.5],
    look: [-0.6, 0.2, -12],
    mood: { fly: 0.7, fov: 40 },
  },
  // 2 · Low over the bay, the lamp's path on the water under him.
  {
    at: [3, 6.5, -42],
    cam: [-3.5, 1.6, 9],
    look: [0.6, -1.2, -14],
    mood: { fly: 1, fov: 44, ev: -1.9 },
  },
  // 3 · The shore, the frame of the church ahead in the fog.
  {
    at: [1.2, 9.5, -88],
    cam: [2.5, 1.4, 9.5],
    look: [-0.6, 0, -16],
    mood: { fly: 1, fov: 44, sat: 0.12, sea: 0.5 },
  },
  // 4 · Through the door.
  {
    at: [0, 8.2, -116],
    cam: [0.6, 1.3, 7.5],
    look: [0, -0.2, -12],
    mood: { fly: 1, fov: 46, sat: 0.06, fog: 0.016, sea: 0.2 },
  },
  // 5 · Stop 1, Structures: in the nave, the lamp lighting the columns he drew.
  {
    at: [0, 7.4, -133],
    cam: [-4.8, -2.6, 6.2],
    look: [0.8, 1.8, -4],
    mood: {
      fly: 0.85,
      fov: 48,
      sat: 0.04,
      fog: 0.014,
      exposure: 1.05,
      ev: -1.3,
      sea: 0.1,
      grain: 0.5,
    },
  },
  // 6 · Down the nave.
  {
    at: [0, 8.6, -150],
    cam: [2.2, 0.4, 7.8],
    look: [0, 2.5, -10],
    mood: { fly: 1, fov: 50, sat: 0.03, fog: 0.016, sea: 0 },
  },
  // 7 · Up at the apse, where the roof is still open.
  {
    at: [0, 15, -158],
    cam: [0.5, -6.5, 4.5],
    look: [0, 8, -1],
    mood: { fly: 1, fov: 52, sat: 0, fog: 0.022, exposure: 0.92 },
  },
  // 8 · Out above the roof, into the low cloud.
  {
    at: [0.8, 31, -156],
    cam: [3.2, -5, 5.2],
    look: [-0.4, 6, -2],
    mood: {
      fly: 1,
      fov: 48,
      sat: 0,
      fog: 0.04,
      fogColor: [0.028, 0.03, 0.036],
      exposure: 0.9,
      clouds: 0.7,
      stars: 0.1,
      ev: -2.3,
    },
  },
  // 9 · Stop 2, The blackout: inside the cloud, the lamp failing, nothing to see.
  {
    at: [2, 46, -148],
    cam: [3.4, 0.8, 5.4],
    look: [-0.8, 0.4, -3],
    mood: {
      fly: 0.6,
      fov: 42,
      sat: 0,
      fog: 0.075,
      fogColor: [0.017, 0.018, 0.021],
      exposure: 0.78,
      lamp: 0.55,
      clouds: 1,
      stars: 0,
      ev: -2.9,
      grain: 0.85,
      bloom: 0.6,
    },
  },
  // 10 · Stop 3, The click: a line of code in the dark, in front of him.
  {
    at: [1.2, 55, -141],
    cam: [-5.4, 0.5, 0.6],
    look: [1.2, 0.35, 1.5],
    camTall: [-5.6, 0.2, 0.4],
    lookTall: [1.0, 0.6, 0.5],
    mood: {
      fly: 0.45,
      fov: 40,
      sat: 0,
      fog: 0.065,
      fogColor: [0.017, 0.018, 0.021],
      exposure: 0.85,
      lamp: 0.6,
      clouds: 1,
      stars: 0,
      ev: -2.4,
      grain: 0.75,
      bloom: 0.8,
    },
  },
  // 10b · It runs: the camera holds by his side while the light comes back.
  {
    at: [0.9, 61, -137],
    cam: [-5.3, -0.3, 1.4],
    look: [1.1, 0.9, 1.2],
    camTall: [-5.6, -0.4, 0.9],
    lookTall: [0.9, 1.1, 0.6],
    mood: {
      fly: 0.75,
      fov: 42,
      sat: 0,
      fog: 0.05,
      fogColor: [0.02, 0.021, 0.025],
      exposure: 0.92,
      lamp: 0.8,
      clouds: 1,
      stars: 0,
      ev: -1.6,
      grain: 0.6,
      bloom: 0.85,
    },
  },
  // 11 · The burst: through the top of the cloud, colour everywhere.
  {
    at: [0.4, 76, -128],
    cam: [2.8, -3.4, 7.5],
    look: [-0.5, 3.5, -6],
    mood: {
      fly: 1,
      fov: 50,
      sat: 1.12,
      fog: 0.004,
      fogColor: [0.03, 0.035, 0.07],
      exposure: 1.18,
      lamp: 1.05,
      clouds: 0.9,
      stars: 1,
      ev: 0,
      grain: 0.3,
      bloom: 0.95,
      colour: 1,
    },
  },
  // 12 · Stop 4, Colour: above a sea of cloud under the Milky Way.
  {
    at: [0, 84, -104],
    cam: [-5.5, 1.2, 9],
    look: [1.6, 0.6, -10],
    mood: {
      fly: 0.9,
      fov: 46,
      sat: 1.1,
      fog: 0.0025,
      fogColor: [0.035, 0.04, 0.08],
      exposure: 1.15,
      lamp: 0.95,
      clouds: 0.85,
      stars: 1,
      ev: 0.3,
      grain: 0.25,
      bloom: 0.9,
      colour: 1,
    },
  },
];

export type StopId = 'opening' | 'structures' | 'blackout' | 'click' | 'colour';

export interface Stop {
  id: StopId;
  /** The knot where it happens. */
  knot: number;
  /** Where on the scroll, 0 to 1. */
  s: number;
}

export const STOPS: readonly Stop[] = [
  { id: 'opening', knot: 0, s: 0 },
  { id: 'structures', knot: 5, s: 0.3 },
  { id: 'blackout', knot: 9, s: 0.56 },
  { id: 'click', knot: 10, s: 0.76 },
  { id: 'colour', knot: 13, s: 1 },
];

const FIRST: Stop = { id: 'opening', knot: 0, s: 0 };

/** At a stop the flight keeps this share of its mean speed: a slow drift, never a dead halt. */
const DRIFT = 0.22;

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const smooth = (x: number): number => x * x * (3 - 2 * x);

/** Scroll position to knot position (0 to KNOTS.length - 1, fractional). */
export function knotAt(s: number): number {
  const x = clamp01(s);
  for (let i = 0; i < STOPS.length - 1; i++) {
    const a = STOPS[i];
    const b = STOPS[i + 1];
    if (!a || !b) continue;
    if (x <= b.s) {
      const t = (x - a.s) / (b.s - a.s);
      const e = DRIFT * t + (1 - DRIFT) * smooth(t);
      return a.knot + (b.knot - a.knot) * e;
    }
  }
  return KNOTS.length - 1;
}

/** Mood at a fractional knot position, eased between knots. */
export function moodAt(k: number): Mood {
  const n = KNOTS.length;
  // Every knot's full mood: what it does not set, it carries over from the one before.
  const full = FULL;
  const i = Math.min(n - 2, Math.max(0, Math.floor(k)));
  const t = smooth(clamp01(k - i));
  const a = full[i] ?? BASE;
  const b = full[i + 1] ?? BASE;
  const m = { ...a };
  for (const key of Object.keys(a) as (keyof Mood)[]) {
    const va = a[key];
    const vb = b[key];
    if (typeof va === 'number' && typeof vb === 'number') {
      (m as Record<keyof Mood, unknown>)[key] = va + (vb - va) * t;
    } else if (Array.isArray(va) && Array.isArray(vb)) {
      (m as Record<keyof Mood, unknown>)[key] = [0, 1, 2].map(
        (j) => (va[j] ?? 0) + ((vb[j] ?? 0) - (va[j] ?? 0)) * t,
      ) as unknown as Vec3;
    }
  }
  return m;
}

const FULL: Mood[] = (() => {
  const out: Mood[] = [];
  let prev = BASE;
  for (const k of KNOTS) {
    const m = { ...prev, ...k.mood };
    out.push(m);
    prev = m;
  }
  return out;
})();

/** The stop nearest to `s`, and how present it is (1 at the stop, 0 far from it). */
export function stopNear(s: number): { stop: Stop; index: number; presence: number } {
  let best = 0;
  let bestD = Infinity;
  STOPS.forEach((st, i) => {
    const d = Math.abs(st.s - s);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  const stop = STOPS[best] ?? FIRST;
  // Text holds for a little either side of the stop, then fades.
  const presence = 1 - smooth(clamp01((bestD - 0.03) / 0.05));
  return { stop, index: best, presence };
}

/**
 * Where the click's line of code is, 0 to 1, across its stop. Typed by 0.3, the error from 0.3 and
 * held over the stop (0.54), fixed by 0.75, run by 0.9, and the light breaks out at 1.
 */
export function clickPhase(s: number): number {
  const c = STOPS[3]?.s ?? 0.76;
  return clamp01((s - (c - 0.07)) / 0.13);
}

/** The scroll position where the line of code has just been fixed and runs. */
export const CLICK_FIXED_S = (STOPS[3]?.s ?? 0.76) - 0.07 + 0.13 * 0.86;
