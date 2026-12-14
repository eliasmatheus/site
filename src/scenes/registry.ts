/**
 * The journey, in order. Each entry places a scene in the world and lists its stops: the
 * beats of its story, as points of its progress (0 to 1). One gesture moves one stop and every
 * step takes the same scroll and the same time, so a scene's length is its number of beats
 * (src/engine/timeline.ts, docs/arquitetura.md, "Ritmo"). Scenes with client code expose a
 * `load` that is only called when the camera gets near (lazy load by proximity).
 */
import type { SceneHooks } from '../engine/engine';
import type { ScenePlacement } from '../engine/timeline';
import { EARTH_STOPS } from './earth/beats';
import { HORIZON_AUTOPILOT, HORIZON_STOPS } from './horizon/beats';
import { FALL_STOPS } from './the-fall/beats';
import { START_AUTOPILOT, START_STOPS } from '../start/stops';

export interface SceneContext {
  /** The scene's layer element. */
  el: HTMLElement;
  mode: 'fly' | 'stack' | 'fade';
}

export type SceneController = (ctx: SceneContext) => SceneHooks;

export interface SceneEntry extends ScenePlacement {
  /** Short label for the progress bar and screen readers. */
  label: string;
  load?: () => Promise<{ default: SceneController }>;
  /**
   * Images the scene shows on its first frame, fetched with its code when the camera gets
   * near, so they are in the cache before the stage lays the scene out (issue #98).
   */
  preload?: readonly string[];
}

// Positions from the prototype (World.dc.html, this.SC).
export const SCENES: readonly SceneEntry[] = [
  {
    id: 'start',
    label: 'To the stars',
    // The first frame, on Earth: who he is and the way in. Then, one gesture each (the first
    // one, or Start the journey), his walk to the lip, down the path, out of sight behind the
    // grass while the lens closes on the base, and the lift-off (src/start/stops.ts). Each plays
    // by itself, as a point of no return; the next gesture follows the rocket into orbit.
    stops: START_STOPS,
    autopilot: START_AUTOPILOT,
    x: 0,
    y: 0,
    gl: true,
    load: () => import('./start/controller'),
    // Its still painted plate and the traveller on it (Start.astro), shown until it draws.
    preload: ['/models/start/painting/bg.webp', '/models/start/painting/traveller.webp'],
  },
  {
    id: 'earth',
    label: 'Leaving Earth',
    // Keyframe 05b: the ring ship leaving a close orbit, a calm breath after the launch. Out of
    // the dark onto the Earth, the ship heading out, then a rest that dims and dissolves into
    // the ringed planet's first stop, already lit. No quest.
    stops: EARTH_STOPS,
    // In from the dark of the walk and out into the ringed planet's lit first stop, full screen:
    // a dissolve, not a card flying in depth.
    dissolve: true,
    x: 0,
    y: 0,
    gl: true,
    load: () => import('./earth/controller'),
  },
  {
    id: 'horizon',
    label: 'Horizon',
    // The departure (ringed planet, wormhole, tunnel, calm, still sky), then the black hole:
    // arrival and the fall. One stop per take, so each one plays.
    stops: HORIZON_STOPS,
    // Past the wormhole's mouth there is no way but on: the tunnel and the calm play by
    // themselves (docs/arquitetura.md, "Ritmo").
    autopilot: [HORIZON_AUTOPILOT],
    x: 0,
    y: 0,
    gl: true,
    load: () => import('./horizon/controller'),
  },
  {
    id: 'the-fall',
    label: 'The fall',
    // Down the tesseract past four moments, to the first computer and its save file. One stop
    // per memory.
    stops: FALL_STOPS,
    // Out of the black hole's flash, full screen: one white over the whole stage, never a
    // card of the next scene flying in from depth.
    flash: true,
    x: 0,
    y: 0,
    gl: true,
    load: () => import('./the-fall/controller'),
  },
  // The Prologue (photography) left the opening on 25/11/2026 (docs/plano.md, Fase 4). Its
  // code stays in src/scenes/prologue until it gets a place in the timeline.
  // The Call, Structures and The Desert left the journey on 26/11/2026 (docs/viagem.md,
  // decision 7): The Call is gone, Structures and The Desert come back as Act IV rooms. Their
  // code stays in src/scenes until then.
  { id: 'to-be-continued', label: 'To be continued', stops: [0], x: 0, y: 0 },
];
