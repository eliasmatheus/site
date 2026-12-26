/**
 * The water: a still basin, one hand deep, that moves only when something touches it. No waves are
 * drawn. The surface is a height field on the GPU that obeys the wave equation, with the term that
 * makes short waves run slower than long ones: a drop opens into a ring, the ring sheds finer rings
 * behind it, rings cross and add up, and the basin goes back to being a mirror.
 *
 * It is touched by three things, all of them real in the scene: the plumb bobs that hang into it,
 * the drops that fall from the weights, and the visitor's hand.
 */
import * as THREE from 'three';

/**
 * Side of the simulated basin (m) and where its middle is: from under the front of the model to
 * the visitor's feet, which is the water that shows the building. Beyond it the water is flat.
 */
export const BASIN = 28;
export const BASIN_Z = 9;
export const GRID = 448;
const STEP = 1 / 120;
/** Touches the shader takes per step. */
const TOUCHES = 12;

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uState;
uniform vec4 uTouch[${TOUCHES}];
const float D = ${(1 / GRID).toFixed(8)};
const float DX = ${(BASIN / GRID).toFixed(8)};
const float DT = ${STEP.toFixed(8)};
float h(float x, float y) { return texture2D(uState, vUv + vec2(x, y) * D).r; }
void main() {
  vec2 s = texture2D(uState, vUv).rg;
  float c = s.r;
  float near = h(1., 0.) + h(-1., 0.) + h(0., 1.) + h(0., -1.);
  float diag = h(1., 1.) + h(-1., 1.) + h(1., -1.) + h(-1., -1.);
  float far = h(2., 0.) + h(-2., 0.) + h(0., 2.) + h(0., -2.);
  // An even Laplacian (9 points), so rings are round, and the Laplacian of the Laplacian (0.083 is
  // the most the grid can take of it before its shortest wave grows by itself).
  float lap = (near * 4. + diag - 20. * c) / 6.;
  float lap2 = far + 2. * diag - 8. * near + 20. * c;
  float speed = 1.05 * DT / DX;
  float a = speed * speed * (lap + 0.07 * lap2);
  // Thin water loses its waves slowly; the edge of the basin swallows them.
  vec2 e = abs(vUv - 0.5) * 2.;
  float edge = smoothstep(0.8, 1., max(e.x, e.y));
  float next = c + (c - s.g) * (1. - 0.0045 - 0.12 * edge) + a;
  next *= 1. - 0.03 * edge;
  float push = 0.;
  vec2 p = (vUv - 0.5) * ${BASIN.toFixed(1)};
  for (int i = 0; i < ${TOUCHES}; i++) {
    vec4 t = uTouch[i];
    vec2 q = p - t.xy;
    float r2 = dot(q, q) / (t.z * t.z);
    // Pushed down in the middle, up around it: the water that leaves has to go somewhere.
    push += t.w * (1. - r2) * exp(-r2);
  }
  // Moved, not thrown: the surface is displaced now and as it was.
  gl_FragColor = vec4(next + push, c + push, 0., 1.);
}`;

export interface Basin {
  texture: THREE.Texture;
  /** Touch the water at (x, z): the radius of what touches it (m) and how much it moves (m). */
  touch(x: number, z: number, radius: number, amount: number): void;
  step(dt: number): void;
  dispose(): void;
}

export function createBasin(renderer: THREE.WebGLRenderer): Basin {
  const make = (): THREE.WebGLRenderTarget =>
    new THREE.WebGLRenderTarget(GRID, GRID, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    });
  // Float when the device can draw to it: small ripples live in the last bits.
  const type = renderer.extensions.has('EXT_color_buffer_float') ? THREE.FloatType : null;
  const linear = renderer.extensions.has('OES_texture_float_linear');
  let from = make();
  let to = make();
  if (type !== null && linear) {
    from.texture.type = type;
    to.texture.type = type;
  }
  const touches = Array.from({ length: TOUCHES }, () => new THREE.Vector4(0, 0, 1, 0));
  const queue: THREE.Vector4[] = [];
  const state = { value: from.texture };
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { uState: state, uTouch: { value: touches } },
    depthTest: false,
    depthWrite: false,
  });
  const scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  scene.add(quad);
  const camera = new THREE.Camera();
  const basin: Basin = {
    texture: from.texture,
    touch(x, z, radius, amount) {
      if (queue.length < 48) queue.push(new THREE.Vector4(x, z - BASIN_Z, radius, amount));
    },
    step(dt) {
      left = Math.min(left + dt, STEP * 5);
      const before = renderer.getRenderTarget();
      while (left >= STEP) {
        left -= STEP;
        for (const t of touches) t.copy(queue.shift() ?? NONE);
        state.value = from.texture;
        renderer.setRenderTarget(to);
        renderer.render(scene, camera);
        [from, to] = [to, from];
      }
      renderer.setRenderTarget(before);
      basin.texture = from.texture;
    },
    dispose() {
      from.dispose();
      to.dispose();
      material.dispose();
      quad.geometry.dispose();
    },
  };
  let left = 0;
  return basin;
}

const NONE = new THREE.Vector4(0, 0, 1, 0);
