/**
 * Scroll timeline: maps document scroll (px) to a camera position in the world and to each
 * scene's progress. Pure functions, no DOM. Camera model from the prototype's `locate()`.
 *
 * The journey is one run of stops. Each scene lists its stops: points of its progress (0 to 1)
 * where the camera rests, one per beat of its story. Every step from one stop to the next is
 * the same length of scroll, inside a scene or across the flight between two, so one gesture
 * (src/engine/pacing.ts) always moves one beat and the scroll bar reads evenly.
 *
 * The camera position `f` is a float: 2 means "resting on scene 2", 2.5 means "halfway through
 * the flight from 2 to 3". A flight is the step between a scene's last stop and the next one's
 * first: the outgoing scene plays what is left of it in the first half, the incoming one what
 * comes before its first stop in the second half.
 */

export interface ScenePlacement {
  id: string;
  /** Offset of the scene in the world, px. z comes from its index. */
  x: number;
  y: number;
  /**
   * The scene's beats: points of its progress (0 to 1, ascending) where the camera rests. One
   * gesture moves one stop. At least one.
   */
  stops: readonly number[];
  /**
   * The scene draws with WebGL. The page holds one live context at a time and the engine
   * hands it to the WebGL scene nearest the camera (src/engine/renderers.ts).
   */
  gl?: boolean;
  /**
   * Points of no return (docs/arquitetura.md, "Ritmo"): past `from`, the story plays by itself
   * to `to` in `ms`, then hands the scroll back. Both are stops of the scene; any stops between
   * them are only rested on the way back up.
   */
  autopilot?: readonly Autopilot[];
  /**
   * The flights into and out of this scene are a dissolve in place, full screen, in every
   * staging mode: no card flying in depth, the two scenes still and full screen. The scene
   * must be dark before its first stop and after its last: the one before it fades to that
   * dark over the first half of the flight in; on the way out it stays whole while it goes
   * dark itself, then gives way to the next one over the second half.
   */
  dissolve?: boolean;
  /**
   * The flight into this scene is a cut through white, in the moving staging modes (fly and
   * stack): both layers stay still and full screen, and one flash over the whole stage,
   * outside every layer, rises to white by the middle of the flight and clears over the
   * second half. The scene before gives way under the white. With reduced motion there is no
   * flash, only the crossfade (src/engine/layers.ts, `flashAt`).
   */
  flash?: boolean;
  /**
   * The flight into this scene is a seam: the two scenes draw the same picture there (one
   * renderer handed from one to the other, src/scenes/passage/session.ts), so both layers stay
   * full screen, still and whole the whole way, in every staging mode, the one before on top
   * until its picture moves under it. No card, no flash, no fade.
   */
  seam?: boolean;
}

export interface Autopilot {
  /** The point of no return: a stop of the scene (its progress, 0 to 1). */
  from: number;
  /** Where the visitor gets the scroll back: a later stop of the scene. */
  to: number;
  /** How long it plays (ms). */
  ms: number;
  /**
   * Going back up through it takes its own pace too, from where the page is to `from`,
   * instead of one beat (the fall into the hole, review of #137). Off by default.
   */
  back?: boolean;
  /**
   * A pilot of one gesture (the passage, A to G): a gesture during it, up or down, waits for it
   * to end instead of being dropped or rewinding it, and so does one while the way back through
   * it plays (src/engine/pacing.ts, `AutopilotSpan.queue`). Off by default.
   */
  queue?: boolean;
}

export interface TimelineConfig {
  /** Scroll length (px) of each step from one stop to the next. */
  step: number;
  /** World distance (px) between consecutive scenes on the z axis. */
  zStep: number;
}

export const DEFAULT_CONFIG: TimelineConfig = { step: 1000, zStep: 3000 };

export interface Timeline {
  scenes: readonly ScenePlacement[];
  config: TimelineConfig;
  /** Index, in the journey's run of stops, of each scene's first stop. */
  first: readonly number[];
  /** Scroll position (px) of each scene's first stop. */
  starts: readonly number[];
  /** Stops in the whole journey. */
  count: number;
  /** Total scroll length (px): first stop to last. The document is this plus one viewport. */
  length: number;
}

export function createTimeline(
  scenes: readonly ScenePlacement[],
  config: TimelineConfig = DEFAULT_CONFIG,
): Timeline {
  if (scenes.length === 0) throw new Error('A timeline needs at least one scene.');
  const first: number[] = [];
  let count = 0;
  for (const s of scenes) {
    const ok =
      s.stops.length > 0 &&
      s.stops.every((p, i) => p >= 0 && p <= 1 && (i === 0 || p > (s.stops[i - 1] ?? 0)));
    if (!ok) throw new Error(`Scene ${s.id} needs stops in 0 to 1, ascending.`);
    for (const a of s.autopilot ?? []) {
      const from = s.stops.indexOf(a.from);
      if (from < 0 || s.stops.indexOf(a.to) <= from || !(a.ms > 0)) {
        throw new Error(`Scene ${s.id}: an autopilot runs from one of its stops to a later one.`);
      }
    }
    first.push(count);
    count += s.stops.length;
  }
  return {
    scenes,
    config,
    first,
    starts: first.map((i) => i * config.step),
    count,
    length: (count - 1) * config.step,
  };
}

export interface Location {
  /** Camera position: integer while resting, fractional while flying. */
  f: number;
  /** Index of the scene whose stops or outgoing flight we are in. */
  index: number;
  /** That scene's progress, 0 to 1. */
  progress: number;
  /** True while flying between `index` and `index + 1`. */
  travelling: boolean;
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
/** Smoothstep easing for flights. */
export const ease = (u: number): number => u * u * (3 - 2 * u);

/** Within this many px of a stop, the camera is on it (scroll lands on whole px). */
const ON_STOP_PX = 1;

/**
 * Position in the run of stops: 2.5 is halfway from the third stop to the fourth. The journey
 * can start at a fractional point of the page (below the landing) while the scroll lands on
 * whole pixels, so a position within a pixel of a stop is that stop: the camera rests there.
 */
export function beatAt(tl: Timeline, scrollY: number): number {
  const b = scrollY / tl.config.step;
  const r = Math.round(b);
  const at = Math.abs(scrollY - r * tl.config.step) < ON_STOP_PX ? r : b;
  return Math.min(tl.count - 1, Math.max(0, at));
}

const lastStop = (tl: Timeline, j: number): number =>
  (tl.first[j] ?? 0) + (tl.scenes[j]?.stops.length ?? 1) - 1;

export function locate(tl: Timeline, scrollY: number): Location {
  const b = beatAt(tl, scrollY);
  // The scene whose first stop is at or before b, the last one when several match.
  let j = 0;
  while (j + 1 < tl.scenes.length && (tl.first[j + 1] ?? Infinity) <= b) j++;
  const out = b - lastStop(tl, j);
  const travelling = out > 0 && j + 1 < tl.scenes.length;
  return {
    f: travelling ? j + ease(out) : j,
    index: j,
    progress: sceneProgress(tl, scrollY, j),
    travelling,
  };
}

/** Progress 0 to 1 of scene j, for any scroll position. */
export function sceneProgress(tl: Timeline, scrollY: number, j: number): number {
  const stops = tl.scenes[j]?.stops;
  const f0 = tl.first[j];
  if (!stops || f0 === undefined) return 0;
  const b = beatAt(tl, scrollY);
  const s0 = stops[0] ?? 0;
  const sLast = stops[stops.length - 1] ?? 1;
  const fl = f0 + stops.length - 1;
  // Before its first stop: what comes before it plays in the second half of the flight in.
  if (b < f0) return j === 0 ? s0 : s0 * clamp01((b - (f0 - 1) - 0.5) / 0.5);
  // After its last stop: the rest plays in the first half of the flight out.
  if (b > fl) return sLast + (1 - sLast) * clamp01((b - fl) / 0.5);
  const k = Math.min(Math.floor(b - f0), stops.length - 2);
  if (k < 0) return s0;
  const a = stops[k] ?? 0;
  const c = stops[k + 1] ?? a;
  return a + (c - a) * (b - f0 - k);
}

/**
 * Scroll position (px) where scene j shows progress p: the inverse of `sceneProgress`, for
 * anchors, tests and anything that needs to land on a point of a scene.
 */
export function scrollFor(tl: Timeline, j: number, p: number): number {
  const stops = tl.scenes[j]?.stops;
  const f0 = tl.first[j];
  if (!stops || f0 === undefined) return 0;
  const s0 = stops[0] ?? 0;
  const sLast = stops[stops.length - 1] ?? 1;
  const fl = f0 + stops.length - 1;
  let b: number;
  if (p < s0) b = j === 0 ? f0 : f0 - 0.5 + 0.5 * (p / s0);
  else if (p > sLast) b = j === tl.scenes.length - 1 ? fl : fl + (0.5 * (p - sLast)) / (1 - sLast);
  else {
    const k = Math.max(
      0,
      stops.findLastIndex((s) => s <= p),
    );
    const a = stops[k] ?? 0;
    const c = stops[k + 1];
    b = f0 + k + (c === undefined || c === a ? 0 : (p - a) / (c - a));
  }
  return b * tl.config.step;
}

/** The scene the visitor is "in": the nearest one to the camera. */
export function activeIndex(f: number): number {
  return Math.round(f);
}

export interface Camera {
  x: number;
  y: number;
  z: number;
}

export function cameraAt(tl: Timeline, f: number): Camera {
  const i0 = Math.max(0, Math.min(tl.scenes.length - 1, Math.floor(f)));
  const i1 = Math.min(tl.scenes.length - 1, i0 + 1);
  const fr = f - i0;
  const a = tl.scenes[i0];
  const b = tl.scenes[i1];
  if (!a || !b) return { x: 0, y: 0, z: 0 };
  return { x: a.x + (b.x - a.x) * fr, y: a.y + (b.y - a.y) * fr, z: f * tl.config.zStep };
}

/** Scroll position of scene j's first stop (for anchors like /#desert). */
export function scrollForScene(tl: Timeline, j: number): number {
  return tl.starts[j] ?? 0;
}

/** Scroll position (px) of every stop of the journey, in order. */
export function stopPositions(tl: Timeline): number[] {
  return Array.from({ length: tl.count }, (_, i) => i * tl.config.step);
}

/** An autopilot in scroll px: from its point of no return to where it hands the scroll back. */
export interface AutopilotSpan {
  from: number;
  to: number;
  ms: number;
  back?: boolean;
  queue?: boolean;
}

/**
 * Every autopilot of the journey, in scroll px, in order, with all it says about gestures.
 * `origin` is where the journey starts in the document (px): the spans are rounded there.
 */
export function autopilotSpans(tl: Timeline, origin = 0): AutopilotSpan[] {
  const at = (y: number): number => (origin ? Math.round(origin + y) : y);
  return tl.scenes.flatMap((s, j) =>
    (s.autopilot ?? []).map((a) => ({
      from: at(((tl.first[j] ?? 0) + s.stops.indexOf(a.from)) * tl.config.step),
      to: at(((tl.first[j] ?? 0) + s.stops.indexOf(a.to)) * tl.config.step),
      ms: a.ms,
      ...(a.back ? { back: true } : {}),
      ...(a.queue ? { queue: true } : {}),
    })),
  );
}

/** Overall journey progress 0 to 1, for the header bar: how many beats are behind. */
export function journeyProgress(tl: Timeline, scrollY: number): number {
  return tl.count <= 1 ? 1 : beatAt(tl, scrollY) / (tl.count - 1);
}
