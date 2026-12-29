/**
 * A prologue: another opening flown before the trip, in the same scene, on the same scroll. The
 * scroll starts at `from` (below zero if it needs the room) and the trip takes over at `until`,
 * its own scroll position there. Until then the trip's app runs as usual, standing at `until`,
 * and the prologue places him, the camera and the light over it (core/app.ts).
 *
 * Optional: without one the app is the trip from its own portrait, exactly as before.
 */
import type * as THREE from 'three';
import type { CameraInput } from '../flight/camera';
import type { Astronaut } from './astronaut';
import type { Pose } from './flight';
import type { Post } from './post';
import type { Frame, StageContext, StageInstance } from './stage';

/** The part of the scroll that belongs to the prologue (core/input.ts). */
export interface PrologueSpan {
  /** Where the page's scroll starts, and where the trip takes over. */
  readonly from: number;
  readonly until: number;
  /** Where a key press may rest on the way. */
  readonly marks: readonly number[];
  /** The pace of the whole scroll, trip included: flight/pace.ts where the trip is on its own. */
  pace(s: number): { weight: number; maxSpeed: number };
  /** Seconds to add to a flight from `a` to `b` for the part of it inside the prologue. */
  seconds(a: number, b: number): number;
}

export interface PrologueKit extends StageContext {
  astronaut: Astronaut;
  post: Post;
  /** A stage that is alive now, by its id (stages/index.ts). */
  stage(id: string): StageInstance | null;
}

/** One moment of the prologue. */
export interface PrologueShot {
  pose: Pose;
  fly: number;
  hover: number;
  /** His ride on the air: metres up, and radians about where he heads. */
  rise: number;
  sway: number;
  /** How much of the trip's own lamp, light trail and fog there is. */
  lamp: number;
  trail: number;
  fog: number;
  /** The opening's words are on; the trip's interface is awake. */
  words: boolean;
  awake: boolean;
}

export interface PrologueStage {
  /** The moment at scroll `s` (below `until`). */
  at(s: number, time: number): PrologueShot;
  /** Places the camera; `live` is what the trip would give its own (flight/camera.ts). */
  camera(camera: THREE.PerspectiveCamera, live: CameraInput): void;
  /** Every frame, the trip's too, before the suit's own pose: his bones as the opening needs. */
  rest(): void;
  /** After the suit's own pose (core/astronaut.ts), before anything is drawn. */
  body(f: Frame): void;
  /** After every stage has had its update: the light, the water and what the opening adds. */
  world(f: Frame): void;
  /** The trip is on its own from this frame on: put everything back as it has it. */
  leave(): void;
  resize(width: number, height: number, dpr: number): void;
}

export interface Prologue extends PrologueSpan {
  create(kit: PrologueKit): Promise<PrologueStage>;
}
