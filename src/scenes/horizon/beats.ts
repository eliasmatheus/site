/**
 * Horizon timeline: the scene's progress (0 to 1) mapped to the departure (the ringed planet,
 * the wormhole, the tunnel, the calm, a still sky) and then the black hole, the fall and the
 * instruments. docs/viagem.md, acts I and II. The stops live here; what the camera and the
 * effects do at each point lives in frame.ts.
 *
 * The scene registry imports this module, and with it the journey's stage script that also
 * loads on the landing: keep it to constants. Code only the scene needs goes in frame.ts,
 * which loads with the scene.
 *
 * The black hole part keeps its own timeline (`q`, 0.2 to 1) and is mapped onto the progress
 * after the departure, so its beats and framings did not have to change.
 */

/**
 * The first stop is already lit (a rim of the planet against the Sun from the first paint); the
 * first gesture opens the exposure the rest of the way by DAWN_END.
 */
export const DAWN_END = 0.03;
/** The first line is on from the start; coming from the landing it waits for the stage (CSS). */
export const TITLE_AT = 0;
/** The film's frame holds for a moment once the planet is up, then the slow pan starts. */
export const PAN_FROM = DAWN_END + 0.012;
/**
 * The first line rides only the first stop: it fades out over the first gesture (from
 * TITLE_FADES to TITLE_LEAVES, tied to the progress, not to a clock), while the planet opens up.
 * The planet's takes then read whole, with no line over any of them (#109).
 */
export const TITLE_FADES = 0.012;
export const TITLE_LEAVES = 0.036;
/** The ringed planet against the light: the camera pans until it sits in the middle. */
export const PAN_END = 0.1;
/** Then it zooms in, the rings level out and we fly under them, past the planet. */
export const PLANET_END = 0.25;
/** A tiny point ahead grows into the wormhole, revealed a little at a time, until its mouth. */
export const MOUTH_AT = 0.35;
/** Between the two: the wormhole a small sphere, bending the planet's stars round it. */
export const WORM_SMALL = 0.285;
/** Inside: the tunnel seen from near its wall, shaking. */
export const TUNNEL_END = 0.42;
/** The calm: speed falls away, the center opens. */
export const CALM_END = 0.46;
/** A still sky; then the black hole. */
export const DEPARTURE_END = 0.5;

/**
 * After the first cut the planet is told in takes, each a share of PAN_END to PLANET_END:
 * the close-up to CLOSE_SHARE, the view from under the planet to UNDER_SHARE, then the ship
 * heads out to the wormhole (the cutscenes end there).
 */
export const CLOSE_SHARE = 0.45;
export const UNDER_SHARE = 0.85;
const take = (share: number): number => PAN_END + (PLANET_END - PAN_END) * share;

/** The black hole's own timeline (q). */
export const Q_START = 0.2;
/**
 * Act II opens on a star: a point with a flare in the still sky (Q_START). It swells into a
 * soft glow (GLOW_Q), then comes into focus, and the first sharp view is a black hole at the
 * Off-axis view (ARRIVE_END, "Meet Elias.").
 */
export const GLOW_Q = 0.28;
export const ARRIVE_END = 0.36;
/** Down to the disk: the camera drops until it skims over the gas (ORBIT_Q). */
export const ORBIT_Q = 0.5;
/**
 * The way down from the Off-axis view to the disk, in three gestures, not one: two stops in
 * between, a third and two thirds of the way.
 */
export const DESCENT_Q = [
  ARRIVE_END + (ORBIT_Q - ARRIVE_END) / 3,
  ARRIVE_END + ((ORBIT_Q - ARRIVE_END) * 2) / 3,
] as const;
/** Faster and faster over the disk; then it lets go and the dive towards the hole starts. */
export const DIVE_START = 0.6;
/** Instruments, shaking and alerts. */
export const FALL_START = 0.7;

/** Scene progress where the black hole timeline reaches q. */
export const atQ = (q: number): number =>
  DEPARTURE_END + ((q - Q_START) / (1 - Q_START)) * (1 - DEPARTURE_END);

/**
 * The last line, every alert up. The next gesture is the flight into The fall, a cut through
 * the stage's white flash (ScenePlacement.flash in src/scenes/registry.ts).
 */
export const LAST_LINE = atQ(0.91);

/**
 * The scene's stops, one gesture each (src/engine/pacing.ts). Through the departure: the first
 * frame, the pan, each take, the way to the wormhole, its mouth, the tunnel, the calm, the still
 * sky with a star in it. Then the black hole, on its own timeline: the star turned glow, Elias
 * at the first sharp view, the orbit over the disk and its point of no return, the skim at
 * full speed, the first alert, the last line with every alert up. The next gesture is the
 * flash and the fall into the next scene.
 */
export const HORIZON_STOPS: readonly number[] = [
  0,
  0.04,
  PAN_END - 0.001,
  take(CLOSE_SHARE) - 0.002,
  take(UNDER_SHARE) - 0.002,
  // The wormhole in the planet's sky: a tiny point once the camera has turned out, then a
  // small sphere bending the stars round it, then its mouth.
  PLANET_END,
  WORM_SMALL,
  MOUTH_AT,
  TUNNEL_END,
  CALM_END,
  DEPARTURE_END,
  atQ(GLOW_Q),
  atQ(ARRIVE_END),
  ...DESCENT_Q.map(atQ),
  atQ(ORBIT_Q),
  atQ(DIVE_START),
  atQ(0.8),
  LAST_LINE,
];

/**
 * The point of no return of the departure: one gesture past the wormhole's mouth and the
 * tunnel and the calm play by themselves, about five seconds, and the scroll is the visitor's
 * again once the tunnel has opened (docs/viagem.md, decision 2). Scrolling up on the way
 * rewinds to the mouth.
 */
export const HORIZON_AUTOPILOT = { from: MOUTH_AT, to: CALM_END, ms: 5000 } as const;
