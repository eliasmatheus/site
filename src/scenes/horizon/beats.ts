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
import { pilotMs, S } from '../passage/stops';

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

/** Scene progress where the black hole timeline reaches q. */
export const atQ = (q: number): number =>
  DEPARTURE_END + ((q - Q_START) / (1 - Q_START)) * (1 - DEPARTURE_END);

/**
 * The passage (src/scenes/passage/stops.ts): from the orbit over the disk (A, keyframe 12),
 * one gesture past the line (B, 13), the spray of the ejection (C, 14), the sphere and its slit
 * (D, 15) and the fall onto the tesseract (E, 15b), the scene's last stop. The flight from E is
 * the seam into The fall: both scenes draw the same picture there.
 */
export const PASSAGE_AT: readonly number[] = [0, 1, 2, 3, 4].map(
  (k) => atQ(ORBIT_Q) + ((1 - atQ(ORBIT_Q)) * k) / 4,
);

/**
 * The scene's stops, one gesture each (src/engine/pacing.ts). Through the departure: the first
 * frame, the pan, each take, the way to the wormhole, its mouth, the tunnel, the calm with a
 * star in its still sky. Then the black hole, on its own timeline: the star turned glow, Elias
 * at the first sharp view, two steps down to the orbit over the disk. From there the passage:
 * its point of no return (A), past the line (B), the ejection (C), the sphere (D) and the fall
 * onto the tesseract (E). The next gesture is the seam into The fall.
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
  ...PASSAGE_AT,
];

/**
 * The point of no return of the departure: one gesture past the wormhole's mouth and the
 * tunnel and the calm play by themselves, about five seconds, and the scroll is the visitor's
 * again once the tunnel has opened (docs/viagem.md, decision 2). Scrolling up on the way
 * rewinds to the mouth.
 */
export const HORIZON_AUTOPILOT = { from: MOUTH_AT, to: CALM_END, ms: 5000 } as const;

const pilot = (a: number, b: number) =>
  ({
    from: PASSAGE_AT[a] ?? 1,
    to: PASSAGE_AT[b] ?? 1,
    ms: pilotMs(PASSAGE_S[a] ?? 0, PASSAGE_S[b] ?? 0),
  }) as const;

/** The passage's stops in the plan's seconds, A to E. */
export const PASSAGE_S: readonly number[] = [S.A, S.B, S.C, S.D, S.E];

/**
 * Past the line there is only forward: B to C (the dive and the ejection), C to D (the dark
 * and the sphere) and D to E (onto the tesseract) each play by themselves, one gesture each.
 * A step up rewinds to where the pilot set off; Work, an anchor, Home or End let go at once.
 */
export const HORIZON_AUTOPILOTS = [
  HORIZON_AUTOPILOT,
  pilot(1, 2),
  pilot(2, 3),
  pilot(3, 4),
] as const;
