/**
 * The contract every piece of the world signs. A stage (or an environment layer, like the sea or
 * the sky) is created once, adds its objects to its own group, and is told every frame where the
 * flight is. It never reads the scroll, the input or another stage: everything it needs comes in
 * the frame. That is what lets three people build stages side by side without touching each
 * other's files.
 *
 * Owners: this file is Opus's (the spine). Change it only by agreement.
 */
import type * as THREE from 'three';
import type { Mood } from '../image/moods';
import type { Lens } from './lens';
import type { PointerField } from './pointer';
import type { Exposure } from './trail';

export interface StageContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  /** Narrow screen or coarse pointer: fewer particles, smaller targets. */
  mobile: boolean;
  /** prefers-reduced-motion: no particles flying, no drift. */
  reduced: boolean;
}

/** Everything a stage may need to know about the moment. Read only. */
export interface Frame {
  /** Scroll position, 0 to 1. */
  s: number;
  /** Knot position, 0 to KNOTS.length - 1 (fractional). */
  k: number;
  /** Seconds since start, and since the last frame. */
  time: number;
  dt: number;
  /** Speed of `s`, per second (signed). */
  speed: number;
  /** The look of this moment (image/moods.ts), already eased between knots. */
  mood: Mood;
  /** How far the light has turned to colour (0 before the click, 1 after it). */
  colour: number;
  /** The flash when the code runs (0 to 1, brief). */
  flash: number;
  /** The click's line of code, 0 to 1 across its stop (journey.ts, clickPhase). */
  click: number;
  /** The astronaut's waist, his lamps and where they point, the lamp colour and strength. */
  body: THREE.Vector3;
  lampPos: THREE.Vector3;
  lampDir: THREE.Vector3;
  lampColor: THREE.Color;
  lamp: number;
  camera: THREE.PerspectiveCamera;
  /** Fog: density and colour (linear), as the scene's FogExp2 has them. */
  fog: number;
  fogColor: THREE.Color;
  /**
   * The pointer in the world (core/pointer.ts): where, how fast, how far it reaches, how present.
   * Shaders read the same through `pointerUniforms`. On a phone, the finger while it is down.
   */
  pointer: PointerField;
  /** Ask for a lens this frame (core/lens.ts): `f.lens.add({ amount: 0.3, chroma: 0.5 })`. */
  lens: Lens;
  /**
   * Half light at the bottom (the tide, 2020), 0 to 1 (core/bands.ts, halfLightAt): the trail, the
   * sound and the moods read it together, and each halves itself by it.
   */
  half: number;
  /** The ad in his hand (the tide): 0 to 1, as his right hand comes up under his chin. */
  hold: number;
  /** His right hand (world). */
  hand: THREE.Vector3;
  /** His lamp out, 0 to 1: at the last beat of the escape, until he catches his light. */
  lampOut: number;
  /** The head of the light (knot): `trailHead - k` is how far it runs ahead of him. */
  trailHead: number;
  /** The whole trail and how long the visitor stayed at each place of it (core/trail.ts). */
  exposure: Exposure;
}

export interface StageInstance {
  /** Everything the stage draws. The app adds it to the scene. */
  group: THREE.Object3D;
  /** Called every frame, before the render. Hide what is far away: `group.visible = ...`. */
  update(f: Frame): void;
  /**
   * Optional, called every frame right after the final image is drawn, while the canvas still
   * holds it (core/stage.ts `ctx.renderer.domElement`): the photograph copies it from here, when
   * asked (Keep the photo).
   */
  afterRender?(f: Frame): void;
  /**
   * Optional: stages are created as the flight comes near and freed when it is far (the cost plan,
   * stages/index.ts WINDOWS). The app frees the group itself; free here only what the stage put
   * elsewhere (on the camera, in the page).
   */
  dispose?(): void;
}

export interface StageModule {
  /** Matches a stop id in core/journey.ts, or 'env:*' for layers that span the whole trip. */
  id: string;
  /** Who builds it (documentation only): 'opus' | 'astra' | 'neon'. */
  owner: 'opus' | 'astra' | 'neon';
  create(ctx: StageContext): StageInstance | Promise<StageInstance>;
}
