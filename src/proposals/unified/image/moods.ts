/**
 * The look of each moment of the trip, keyed by knot id (flight/route.ts). A knot that does not
 * set a value keeps the one before it; between knots everything eases.
 *
 * Owner: Astra (the image). First values by Opus, from the three readings: blue and coral from
 * the portrait on, the church desaturated, the cloud silver and low, colour taking whole surfaces
 * only after the click.
 */

export type Vec3 = readonly [number, number, number];

export interface Mood {
  /** Tone-mapping exposure. */
  exposure: number;
  /** Saturation of the final image: 0 is black and white. */
  sat: number;
  /** Exponential fog density, and its colour (linear RGB). */
  fog: number;
  fogColor: Vec3;
  /** Helmet lamps, 0 (off) to 1; above 1 is the click's flash. */
  lamp: number;
  /** Stars and Milky Way, 0 to 1. */
  stars: number;
  /** Bloom strength, film grain. */
  bloom: number;
  grain: number;
  /** Colour of the light (trail and lamp) before the click overrides it. */
  colour: number;
  /** How much he flies (0 stands, 1 flies). */
  fly: number;
  /** Camera vertical field of view, degrees (landscape). */
  fov: number;
  /**
   * The same on a portrait screen (aspect < 1), before the portrait widening of flight/camera.ts.
   * A knot that sets `fov` and not this one sets both.
   */
  fovTall: number;
  /** The sea: reflection and glitter, 0 to 1 (0 also switches the reflection off). */
  water: number;
  /** The cloud layers, 0 to 1. */
  clouds: number;
  /** The storm sky (silver-edged cloud bands, coral horizon), 0 to 1. */
  storm: number;
  /** The dawn sky (violet and gold, the sun's glow ahead), 0 to 1. */
  dawn: number;
}

export const BASE: Mood = {
  exposure: 1.04,
  sat: 1,
  fog: 0.0026,
  fogColor: [0.018, 0.032, 0.058],
  lamp: 0,
  stars: 0.55,
  bloom: 0.27,
  grain: 0.23,
  colour: 0,
  fly: 0,
  fov: 34,
  fovTall: 34,
  water: 1,
  clouds: 0,
  storm: 1,
  dawn: 0,
};

export const MOODS: Record<string, Partial<Mood>> = {
  portrait: { fog: 0.013 },
  helmet: { fog: 0.005, lamp: 1, fov: 38, fly: 0 },
  lift: { fog: 0.0026, fly: 1, fov: 42 },
  bay: { fly: 1, fov: 44, sat: 0.93, lamp: 0.33, fog: 0.011, dawn: 0 },
  loop1: { sat: 0.92, fog: 0.012, lamp: 0.19 },
  loop3: { fog: 0.012, lamp: 0.24 },
  shore: { sat: 0.45, fog: 0.008 },
  door: {
    lamp: 0.32,
    bloom: 0.34,
    sat: 1,
    dawn: 0.08,
    fogColor: [0.067, 0.096, 0.13],
    fog: 0.014,
    // Wide on a phone so the whole portal fits the portrait frame; a normal lens on a desktop.
    fov: 48,
    fovTall: 65,
  },
  nave: {
    sat: 0.94,
    exposure: 1.13,
    fog: 0.013,
    fov: 50,
    fovTall: 66,
    fly: 1,
    dawn: 0.12,
    bloom: 0.25,
  },
  nave2: { sat: 1, fov: 54, fovTall: 72, fly: 1, dawn: 0.1, bloom: 0.24 },
  // The phone's lens closes in two steps (nave2, apse, bay) rather than all at once.
  apse: { sat: 0.8, dawn: 0.22, fog: 0.018, exposure: 1.05, fov: 52, fovTall: 60 },
  roof: {
    lamp: 0.16,
    bloom: 0.18,
    sat: 0.5,
    fog: 0.016,
    fogColor: [0.05, 0.062, 0.078],
    clouds: 0,
    water: 1,
    stars: 0.2,
    fov: 48,
  },
  cloud: {
    sat: 0.6,
    fog: 0.016,
    fogColor: [0.045, 0.052, 0.064],
    exposure: 0.95,
    lamp: 0.13,
    clouds: 0,
    water: 1,
    stars: 0,
    grain: 0.6,
    bloom: 0.29,
    fov: 42,
    fly: 1,
  },
  click: {
    sat: 1,
    fog: 0.009,
    fogColor: [0.55, 0.66, 0.72],
    exposure: 1.08,
    grain: 0.22,
    lamp: 0.6,
    fov: 40,
    fly: 1,
  },
  runs: { fogColor: [0.94, 0.71, 0.46], lamp: 0.8, fog: 0.012, fly: 1, fov: 42 },
  burst: {
    water: 0,
    sat: 1.1,
    fog: 0.004,
    fogColor: [0.93, 0.68, 0.41],
    exposure: 1.2,
    lamp: 1.05,
    clouds: 0.9,
    stars: 1,
    bloom: 0.36,
    grain: 0.3,
    colour: 1,
    fly: 1,
    fov: 50,
    storm: 0,
    dawn: 0.3,
  },
  above: { bloom: 0.16, exposure: 1.04, dawn: 0.35, clouds: 0.85, fov: 46 },
  gate1: { clouds: 0.5, fog: 0.002, dawn: 0.4, fov: 52 },
  liftoff: { clouds: 0.1, fov: 54, bloom: 0.46, fogColor: [0.17, 0.049, 0.028] },
  gate3: { clouds: 0, fov: 52 },
  pages: { fov: 50, fogColor: [0.015, 0.056, 0.23], fog: 0.009, bloom: 0.39, exposure: 1.12 },
  test: { fov: 52, fogColor: [0.008, 0.098, 0.075], fog: 0.005, bloom: 0.18 },
  // Down through the clouds of the climb to the first job: a cold dusk, the sun low and orange
  // on the far shore, dark water. The light of the trip keeps its jade (core/bands.ts).
  descend: {
    fov: 50,
    clouds: 0.9,
    fog: 0.004,
    fogColor: [0.11, 0.13, 0.17],
    exposure: 1.04,
    bloom: 0.2,
    stars: 0,
    storm: 0.85,
    dawn: 0.55,
    water: 1,
  },
  rebuildIn: {
    fov: 44,
    clouds: 0,
    water: 1,
    fog: 0.0042,
    fogColor: [0.05, 0.068, 0.1],
    exposure: 1.06,
    bloom: 0.22,
    storm: 0.9,
    dawn: 0.52,
    stars: 0.05,
    sat: 0.95,
  },
  // Inside and out: the sky cools, the bridge holds the frame.
  rebuild: { fov: 51, bloom: 0.26, exposure: 1.04, dawn: 0.47, fog: 0.0036, stars: 0.18 },
  rebuildOut: {
    fov: 48,
    bloom: 0.3,
    dawn: 0.4,
    fogColor: [0.03, 0.04, 0.07],
    fog: 0.003,
    stars: 0.4,
  },
  // The second take-off: night over the bridge, the thread the brightest thing in it.
  thread: {
    fov: 50,
    bloom: 0.36,
    exposure: 1.02,
    fogColor: [0.016, 0.02, 0.045],
    fog: 0.0024,
    stars: 0.7,
    water: 1,
    dawn: 0.2,
  },
  scale: {
    fov: 56,
    bloom: 0.42,
    exposure: 1.1,
    stars: 0.9,
    fog: 0.002,
    fogColor: [0.014, 0.022, 0.04],
    water: 1,
    dawn: 0.4,
  },
  tunnel: { water: 0, fov: 52 },
  dawnIn: { dawn: 0.8, exposure: 1.21, stars: 1, fog: 0.0015, fogColor: [0.084, 0.057, 0.039] },
  dawn: { lamp: 0.45, dawn: 1, exposure: 1.05, bloom: 0.074, sat: 1.02, fov: 54 },
  photograph: {
    water: 1,
    storm: 0.85,
    dawn: 0.45,
    fov: 46,
    fog: 0.0006,
    fly: 1,
    lamp: 0.9,
    bloom: 0.53,
  },

  descent: { water: 1, clouds: 0, dawn: 1, storm: 0, fog: 0.002, fly: 1, lamp: 0.8, fov: 46 },
  home: {
    water: 1,
    clouds: 0,
    dawn: 1,
    storm: 0,
    stars: 0.09,
    fog: 0.002,
    fly: 0,
    lamp: 0,
    fov: 34,
    exposure: 1.2,
    sat: 1.05,
    fogColor: [0.21, 0.11, 0.094],
    bloom: 0.32,
  },
};
