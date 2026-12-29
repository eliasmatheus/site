/**
 * The pointer field: where the visitor's pointer is in the world, how fast it moves and how far it
 * reaches, the same for every stage. Shaders read it as uniforms (`pointerUniforms`, with the GLSL
 * in `POINTER_GLSL`); code reads it in the frame (`f.pointer`).
 *
 * The rule (Elias, 2026-12-29): what the pointer does must mean something in the world it touches.
 * It never bends the picture and never pushes solid things. Loose matter (water, dust, spray) gives
 * way to the hand; a thing pointed at answers for what it is (`pick`).
 *
 * The point lives on the plane through him that faces the camera, so the pointer is "at his
 * depth": things near him feel it most. Its reach is a share of the distance to the camera, so it
 * keeps about the same size on screen.
 *
 * On a phone there is no pointer. The finger plays its part while it is on the glass: the swipe
 * that flies him is also the hand that brushes the world, with no permission to ask (tilt would
 * need one on iOS) and nothing running while the phone sits still. A short tap also picks what is
 * under it; a swipe never does. prefers-reduced-motion turns the field off, but not the pick: what
 * a thing has to say is still said, without the motion.
 *
 * Owner: Opus.
 */
import * as THREE from 'three';

export interface PointerField {
  /** Screen position, -1 to 1 (y up). */
  ndc: THREE.Vector2;
  /** The ray under the pointer. */
  ray: THREE.Ray;
  /** World point at his depth, its velocity (world units per second) and reach (world units). */
  world: THREE.Vector3;
  velocity: THREE.Vector3;
  radius: number;
  /** 0 to 1: how present the pointer is (fades out when still or gone). */
  active: number;
  /** Screen position 0 to 1 (bottom left), and its velocity in screen heights per second. */
  uv: THREE.Vector2;
  uvVelocity: THREE.Vector2;
  /**
   * The visitor is pointing at the world right now: the mouse is moving over it (not over the
   * interface), or a finger has just tapped it. A mouse at rest never starts a pick.
   */
  pick: boolean;
}

export const pointerUniforms = {
  uPointer: { value: new THREE.Vector3(0, -1e4, 0) },
  uPointerVel: { value: new THREE.Vector3() },
  uPointerRadius: { value: 1 },
  uPointerOn: { value: 0 },
};

/**
 * GLSL for any shader: declare the uniforms (spread `pointerUniforms` into the material's) and
 * use `pointerFalloff(worldPos)` (1 under the pointer, 0 outside its reach) or
 * `pointerPush(worldPos)` (a displacement away from it, dragged along its motion).
 */
export const POINTER_GLSL = /* glsl */ `
uniform vec3 uPointer;
uniform vec3 uPointerVel;
uniform float uPointerRadius;
uniform float uPointerOn;
float pointerFalloff(vec3 w) {
  float d = distance(w, uPointer) / max(uPointerRadius, 1e-3);
  return uPointerOn * exp(-d * d * 2.2);
}
vec3 pointerPush(vec3 w) {
  vec3 away = w - uPointer;
  float l = length(away);
  vec3 dir = l > 1e-4 ? away / l : vec3(0.0);
  return (dir * 0.5 * uPointerRadius + uPointerVel * 0.08) * pointerFalloff(w);
}
`;

/** A tap: a finger down for less than this (s), moving less than this (CSS px). */
const TAP_TIME = 0.35;
const TAP_MOVE = 10;
/** How long after the mouse moves the pick still follows it (s): the field trails it a little. */
const PICK_FOR = 0.25;

export function createPointer(o: { reduced: boolean; canvas: HTMLElement }): {
  field: PointerField;
  /** Each frame, after the camera has moved: `body` is his position. */
  update(camera: THREE.PerspectiveCamera, body: THREE.Vector3, dt: number): void;
} {
  const field: PointerField = {
    ndc: new THREE.Vector2(),
    ray: new THREE.Ray(),
    world: new THREE.Vector3(0, -1e4, 0),
    velocity: new THREE.Vector3(),
    radius: 1,
    active: 0,
    uv: new THREE.Vector2(0.5, 0.5),
    uvVelocity: new THREE.Vector2(),
    pick: false,
  };
  // The raw input: where, and until when it counts.
  const at = new THREE.Vector2();
  let seen = false;
  let down = false;
  let lastMove = -1e9;
  let pulse = 0;
  /** The mouse is over the picture, not over a link or a button. */
  let onWorld = false;
  /** A finger went down here, then; still a tap until it moves or stays too long. */
  const tapAt = new THREE.Vector2();
  let tapFrom = -1e9;
  let tapped = false;
  const now = (): number => performance.now() / 1000;
  const set = (x: number, y: number): void => {
    at.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2);
    if (!seen) field.ndc.copy(at);
    seen = true;
    lastMove = now();
  };
  addEventListener(
    'pointermove',
    (e) => {
      // Fingers are followed by the touch events below.
      if (e.pointerType !== 'mouse') return;
      set(e.clientX, e.clientY);
      onWorld = !(e.target instanceof Element && e.target.closest('a, button, nav, header'));
    },
    { passive: true },
  );
  document.documentElement.addEventListener('pointerleave', () => (lastMove = -1e9), {
    passive: true,
  });
  // The finger: only on the picture, never on buttons; it never stops the scroll.
  o.canvas.addEventListener(
    'touchstart',
    (e) => {
      const t = e.touches[0];
      if (!t) return;
      down = true;
      set(t.clientX, t.clientY);
      field.ndc.copy(at);
      pulse = 1;
      onWorld = false;
      tapAt.set(t.clientX, t.clientY);
      tapFrom = e.touches.length === 1 ? now() : -1e9;
    },
    { passive: true },
  );
  addEventListener(
    'touchmove',
    (e) => {
      const t = e.touches[0];
      if (!down || !t) return;
      set(t.clientX, t.clientY);
      if (Math.hypot(t.clientX - tapAt.x, t.clientY - tapAt.y) > TAP_MOVE) tapFrom = -1e9;
    },
    { passive: true },
  );
  addEventListener(
    'touchend',
    () => {
      if (down && now() - tapFrom < TAP_TIME) tapped = true;
      down = false;
      lastMove = now();
    },
    { passive: true },
  );
  addEventListener('touchcancel', () => (down = false), { passive: true });

  const plane = new THREE.Plane();
  const fwd = new THREE.Vector3();
  const prev = new THREE.Vector3();
  const nextUv = new THREE.Vector2();
  const step = new THREE.Vector2();
  const hit = new THREE.Vector3();
  let had = false;
  return {
    field,
    update(camera, body, dt) {
      field.pick = false;
      if (!seen) return;
      if (tapped) field.ndc.copy(at);
      // Follow the input closely, but not to the pixel: a hand, not a cursor.
      field.ndc.lerp(at, 1 - Math.exp(-dt * 18));
      field.ray.origin.setFromMatrixPosition(camera.matrixWorld);
      field.ray.direction
        .set(field.ndc.x, field.ndc.y, 0.5)
        .unproject(camera)
        .sub(field.ray.origin)
        .normalize();
      camera.getWorldDirection(fwd);
      plane.setFromNormalAndCoplanarPoint(fwd, body);
      field.pick = tapped || (onWorld && now() - lastMove < PICK_FOR);
      tapped = false;
      // Reduced motion: it can point at things, but nothing gives way to it.
      if (o.reduced) return;
      if (field.ray.intersectPlane(plane, hit)) field.world.copy(hit);
      const dist = field.ray.origin.distanceTo(body);
      field.radius = Math.max(0.6, dist * 0.22);
      // Velocities, smoothed: in the world, and on screen (in screen heights per second).
      nextUv.set((field.ndc.x + 1) / 2, (field.ndc.y + 1) / 2);
      if (had && dt > 0) {
        fwd.subVectors(field.world, prev).divideScalar(dt);
        field.velocity.lerp(fwd, 1 - Math.exp(-dt * 10));
        step.subVectors(nextUv, field.uv).divideScalar(dt);
        step.x *= camera.aspect;
        field.uvVelocity.lerp(step, 1 - Math.exp(-dt * 10));
      }
      prev.copy(field.world);
      field.uv.copy(nextUv);
      had = true;
      // Present while it moves (or the finger is down), then fading over a second and a half.
      const idle = now() - lastMove;
      const target = down ? 1 : Math.max(0, 1 - Math.max(0, idle - 1) / 1.5);
      pulse = Math.max(0, pulse - dt * 2.5);
      field.active += (Math.max(target, pulse) - field.active) * (1 - Math.exp(-dt * 8));
      pointerUniforms.uPointer.value.copy(field.world);
      pointerUniforms.uPointerVel.value.copy(field.velocity);
      pointerUniforms.uPointerRadius.value = field.radius;
      pointerUniforms.uPointerOn.value = field.active;
    },
  };
}
