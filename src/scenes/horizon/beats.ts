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

/** Out of the cabin, facing the wormhole. */
export const PLANET_END = 0.25;
/** A tiny point ahead grows into the wormhole, revealed a little at a time, until its mouth. */
export const MOUTH_AT = 0.35;
/** Between the two: the wormhole a small sphere, bending the planet's stars round it. */
export const WORM_SMALL = 0.285;
/** Inside: the tunnel seen from near its wall, shaking. */
export const TUNNEL_END = 0.42;
/** The calm: speed falls away, the center opens. */
export const CALM_END = 0.46;
/**
 * Where the departure's timeline hands over to the black hole's (atQ). Not a stop any more: out
 * of the tunnel, the first gesture already closes in on the star (handoff of 15/12/2026).
 */
export const DEPARTURE_END = 0.5;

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
 * frame, the pan, each take, the way to the wormhole, its mouth, the tunnel, the calm with a
 * star in its still sky. Then the black hole, on its own timeline: the star turned glow (already
 * a shadow with a gold arc), Elias
 * at the first sharp view, the orbit over the disk and its point of no return, the skim at
 * full speed, the first alert, the last line with every alert up. The next gesture is the
 * flash and the fall into the next scene.
 */
export const HORIZON_STOPS: readonly number[] = [
  0,
  0.04,
  0.078,
  // Three passes along the rings, two over the hull, two at the limb and the instruments.
  0.09,
  0.118,
  0.146,
  0.155,
  0.184,
  0.194,
  0.22,
  0.227,
  // The wormhole in the planet's sky: a tiny point once the camera has turned out, then a
  // small sphere bending the stars round it, then its mouth.
  PLANET_END,
  WORM_SMALL,
  MOUTH_AT,
  TUNNEL_END,
  CALM_END,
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
