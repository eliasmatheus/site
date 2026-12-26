/**
 * The pointer field: where the visitor's pointer is in the world, how fast it moves and how far it
 * reaches, the same for every stage. Shaders read it as uniforms (`pointerUniforms`, with the GLSL
 * in `POINTER_GLSL`); built-in materials take it with `attachPointer(material, strength)`; code
 * reads it in the frame (`f.pointer`).
 *
 * The point lives on the plane through him that faces the camera, so the pointer is "at his
 * depth": things near him feel it most. Its reach is a share of the distance to the camera, so it
 * keeps about the same size on screen.
 *
 * On a phone there is no pointer. The finger plays its part while it is on the glass: the swipe
 * that flies him is also the hand that brushes the world, with no permission to ask (tilt would
 * need one on iOS) and nothing running while the phone sits still. A tap leaves a short pulse.
 * prefers-reduced-motion turns the field off.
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
}

export const pointerUniforms = {
  uPointer: { value: new THREE.Vector3(0, -1e4, 0) },
  uPointerVel: { value: new THREE.Vector3() },
  uPointerRadius: { value: 1 },
  uPointerOn: { value: 0 },
  /** On screen: -1 to 1, and the screen's aspect, for things far from his depth. */
  uPointerNdc: { value: new THREE.Vector2(0, 0) },
  uPointerAspect: { value: 1 },
};

/**
 * GLSL for any shader: declare the uniforms (spread `pointerUniforms` into the material's) and
 * use `pointerFalloff(worldPos)` (1 under the pointer, 0 outside its reach) or
 * `pointerPush(worldPos)` (a displacement away from it, dragged along its motion). For things
 * at any depth (a swarm in the sky): `pointerScreenPush(clipPos)` after gl_Position, which moves
 * the point away from the pointer on screen (`gl_Position.xy += pointerScreenPush(gl_Position)`).
 */
export const POINTER_GLSL = /* glsl */ `
uniform vec3 uPointer;
uniform vec3 uPointerVel;
uniform float uPointerRadius;
uniform float uPointerOn;
uniform vec2 uPointerNdc;
uniform float uPointerAspect;
vec2 pointerScreenPush(vec4 clip) {
  vec2 n = clip.xy / max(clip.w, 1e-4);
  vec2 d = (n - uPointerNdc) * vec2(uPointerAspect, 1.0);
  float f = uPointerOn * exp(-dot(d, d) / 0.03);
  vec2 dir = length(d) > 1e-4 ? normalize(d) : vec2(0.0);
  return dir / vec2(uPointerAspect, 1.0) * f * 0.22 * clip.w;
}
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

/**
 * Lets a built-in material (standard, basic, physical...) bend under the pointer: its vertices
 * move by `pointerPush` times `strength` (world units per unit of reach). Instanced meshes too.
 */
export function attachPointer(material: THREE.Material, strength = 0.6): void {
  const before = material.onBeforeCompile.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    Object.assign(shader.uniforms, pointerUniforms, { uPointerStrength: { value: strength } });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\n${POINTER_GLSL}\nuniform float uPointerStrength;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
  mat4 pm = modelMatrix;
  #ifdef USE_INSTANCING
  pm = modelMatrix * instanceMatrix;
  #endif
  vec3 pw = (pm * vec4(transformed, 1.0)).xyz;
  vec3 push = pointerPush(pw) * uPointerStrength;
  transformed += inverse(mat3(pm)) * push;
}`,
      );
  };
  const key = material.customProgramCacheKey.bind(material);
  material.customProgramCacheKey = () => `${key()}|pointer`;
}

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
  };
  // The raw input: where, and until when it counts.
  const at = new THREE.Vector2();
  let seen = false;
  let down = false;
  let lastMove = -1e9;
  let pulse = 0;
  const now = (): number => performance.now() / 1000;
  const set = (x: number, y: number): void => {
    at.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2);
    if (!seen) field.ndc.copy(at);
    seen = true;
    lastMove = now();
  };
  if (!o.reduced) {
    addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerType === 'mouse' || down) set(e.clientX, e.clientY);
      },
      { passive: true },
    );
    addEventListener('pointerleave', () => (lastMove = -1e9), { passive: true });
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
      },
      { passive: true },
    );
    addEventListener(
      'touchmove',
      (e) => {
        const t = e.touches[0];
        if (down && t) set(t.clientX, t.clientY);
      },
      { passive: true },
    );
    addEventListener(
      'touchend',
      () => {
        down = false;
        lastMove = now();
      },
      { passive: true },
    );
  }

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
      if (o.reduced || !seen) {
        field.active = 0;
        pointerUniforms.uPointerOn.value = 0;
        return;
      }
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
      pointerUniforms.uPointerNdc.value.copy(field.ndc);
      pointerUniforms.uPointerAspect.value = camera.aspect;
    },
  };
}

const lean = {
  fwd: new THREE.Vector3(),
  to: new THREE.Vector3(),
  target: new THREE.Vector3(),
  q: new THREE.Quaternion(),
  id: new THREE.Quaternion(),
};

/**
 * Turns an object (or an instance's dummy, before `updateMatrix`) a few degrees towards the
 * pointer when the pointer is near it, its face (+z) leaning to the hand; called each frame after
 * its own rotation is set, it lets go by itself when the pointer leaves. `max` in radians, `reach`
 * in pointer radii. The object's position is taken as world (a group at the origin). Pass the
 * camera to measure on screen instead (for things far from his depth).
 */
export function leanToPointer(
  o: THREE.Object3D,
  p: PointerField,
  max = 0.35,
  reach = 1.6,
  camera?: THREE.Camera,
): void {
  if (p.active < 0.001) return;
  let d: number;
  if (camera) {
    // Measured on screen, and leaning to the point under the pointer at the object's own depth.
    lean.to.copy(o.position).project(camera);
    d = Math.hypot(lean.to.x - p.ndc.x, lean.to.y - p.ndc.y) / (0.22 * reach);
    p.ray.at(p.ray.origin.distanceTo(o.position), lean.target);
  } else {
    d = o.position.distanceTo(p.world) / (p.radius * reach);
    lean.target.copy(p.world);
  }
  const w = p.active * Math.exp(-d * d * 2);
  if (w < 0.001) return;
  lean.fwd.set(0, 0, 1).applyQuaternion(o.quaternion);
  lean.to.subVectors(lean.target, o.position).normalize();
  lean.q.setFromUnitVectors(lean.fwd, lean.to);
  const angle = 2 * Math.acos(Math.min(1, Math.abs(lean.q.w)));
  if (angle < 1e-4) return;
  lean.id.identity().slerp(lean.q, Math.min(1, (max * w) / angle));
  o.quaternion.premultiply(lean.id);
}
