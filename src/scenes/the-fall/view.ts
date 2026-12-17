/**
 * The fall's camera: where it is and what it looks at for a frame, and the projection that
 * fits the canvas. No WebGL, so it is tested on its own (view.test.ts).
 *
 * The projection is set from the canvas size the view last fitted, never from the
 * renderer's own idea of its size: a renderer built again on a canvas that already has the
 * right pixel size (the gl slot's fresh canvas, src/scenes/gl-slot.ts) reports that size from
 * the start, and a check against it would leave the camera at its first aspect (issue: the
 * CRT stretched or squeezed on the way back).
 */
import type { PerspectiveCamera } from 'three';
import { smooth } from './beats';
import {
  COMPUTER,
  FREE,
  LEAN_FROM,
  LEAN_TO,
  MEMORY_T,
  NAV_DIR,
  PORTRAIT_LEAN,
  memoryAt,
  pathAt,
} from './path';
import type { Frame } from './world';

/** What a renderer has to offer to be fitted: three's WebGLRenderer. */
export interface Sizable {
  setSize(width: number, height: number, updateStyle?: boolean): void;
}

export interface View {
  /** Fit the renderer and the projection to the canvas (CSS px). True when it changed. */
  fit(w: number, h: number): boolean;
}

export function createView(renderer: Sizable, cam: PerspectiveCamera): View {
  let fw = 0;
  let fh = 0;
  return {
    fit(w, h) {
      if (w === fw && h === fh) return false;
      fw = w;
      fh = h;
      renderer.setSize(w, h, false);
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
      return true;
    },
  };
}

/** The memories and the first computer, where the gaze swings as they are passed. */
const SIGHTS = [...MEMORY_T.map((t, i) => ({ ...memoryAt(i), t })), { ...COMPUTER, t: 1 }];

export interface Aim {
  /** 0 in free fall, 1 once righted and navigating. */
  nav: number;
  portrait: boolean;
}

/** Place the camera for a frame of a canvas w by h (CSS px). */
export function aim(
  cam: PerspectiveCamera,
  { fall, through, lookX, lookY, speed, now }: Frame,
  w: number,
  h: number,
  still: boolean,
): Aim {
  const p = pathAt(fall);
  // The free fall is the passage's now (src/scenes/passage/pose.ts): from its end, at FREE,
  // the camera is levelled and navigating.
  const nav = fall >= FREE - 1e-6 ? 1 : smooth(FREE - 0.05, FREE + 0.06, fall);
  const ahead = { x: NAV_DIR.x, z: NAV_DIR.z };
  const side = { x: Math.SQRT1_2, z: -Math.SQRT1_2 };
  // Through the end: on into the first computer's screen.
  const px = p.x + ahead.x * through * 9;
  const pz = p.z + ahead.z * through * 9;
  const py = p.y;

  // Free fall: down the shaft, tumbling and spinning, out of control.
  const tumble = still ? 0 : (1 - smooth(0, 0.1, fall)) * 0.8 + (1 - nav) * 0.18;
  const spin = fall * Math.PI * 2.4 + (still ? 0 : Math.sin(now / 2600) * 0.05);
  const roll = spin + tumble * Math.sin(now / 430);
  const fallLook = { x: px + lookX * 0.4, y: py - 20, z: pz + lookY * 0.4 };
  const fallUp = { x: Math.sin(roll), y: 0, z: Math.cos(roll) };

  // Navigation: level, looking along the diagonal, a little down. The grid runs to two
  // vanishing points, one each side. Upright, afloat at G, it leans towards the first memory
  // (the pose at G leans the same, src/scenes/passage/pose.ts) until the gaze swings to it.
  const portrait = w / h < 0.8;
  const lean = portrait ? PORTRAIT_LEAN * (1 - smooth(LEAN_FROM, LEAN_TO, fall)) : 0;
  const navLook = {
    x: px + ahead.x * 20 + side.x * (lookX * 3 - lean),
    y: py - 2.2 - lookY * 2,
    z: pz + ahead.z * 20 + side.z * (lookX * 3 - lean),
  };
  let gx = fallLook.x + (navLook.x - fallLook.x) * nav;
  let gy = fallLook.y + (navLook.y - fallLook.y) * nav;
  let gz = fallLook.z + (navLook.z - fallLook.z) * nav;
  // Passing a memory, the gaze swings to it, then back to the way ahead.
  for (const m of SIGHTS) {
    const k = Math.max(0, 1 - Math.abs(m.t - fall) / 0.07);
    const pull = k * k * (3 - 2 * k) * nav * (still ? 0.45 : 0.6) * (m.t === 1 ? 0 : 1);
    gx += (m.x - gx) * pull;
    gy += (m.y + 1 - gy) * pull;
    gz += (m.z - gz) * pull;
  }
  cam.position.set(
    px + side.x * lookX * 1.2 * nav + lookX * 1.4 * (1 - nav),
    py,
    pz + side.z * lookX * 1.2 * nav + lookY * 1.4 * (1 - nav),
  );
  cam.up.set(fallUp.x * (1 - nav), nav, fallUp.z * (1 - nav)).normalize();
  cam.lookAt(gx, gy, gz);
  // The shaft through a normal lens; the glide through an ultra-wide one. Speed opens it
  // a little more, like a jump.
  const shaftFov = portrait ? 82 : 62;
  const wideFov = portrait ? 104 : 84;
  cam.fov = shaftFov + (wideFov - shaftFov) * nav + through * 16 + (still ? 0 : speed * 8);
  cam.updateProjectionMatrix();
  return { nav, portrait };
}
