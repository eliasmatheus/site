/**
 * In time: the black hole he conducts in front of (Elias's choice, 20/12: the black hole, whole
 * body, soft light), where the ringed planet was. A dark horizon, a calm golden accretion disk
 * with its light bent over the top and under the bottom of the shadow, the glow held close round
 * the horizon (his rule: never at the disk's outer edge). It rhymes with the opening's eclipse:
 * a dark disc in a crown of light, about the same size in the frame.
 *
 * The picture is ray traced once, at the gate (rays bent around a Schwarzschild hole, as in the
 * old journey's Horizon, src/scenes/horizon/shader.ts), into a texture of its own; in flight it is
 * a single quad facing the camera, its disk turning slowly. Nothing is computed per frame but a
 * texture read.
 *
 * Owner: Opus.
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { knotIndex } from '../core/journey';

/**
 * Beside the dawn sun (image/sky.ts, (-282, 420, -860)), which burns right at the shadow's edge,
 * the point of light on the rim of the opening's eclipse: a dark disc in a crown of light.
 */
const CENTER = new THREE.Vector3(-232, 383, -860);
/** Half the quad's width, in the bake's units: the disk ends at 13, the shadow at about 2.6. */
const SPAN = 15;
/** The shadow's angular radius in the frame, as the opening's eclipse (image/sky.ts, ~0.06). */
const SHADOW_ANGLE = 0.1;

const BAKE_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy * 2.0, 0.0, 1.0);
}`;

const BAKE_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTilt, uSpan;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * noise(p); p *= 2.07; a *= 0.5; }
  return s;
}

void main() {
  vec2 q = vUv * 2.0 - 1.0;
  float D = 34.0;
  vec3 cam = vec3(0.0, sin(uTilt) * D, cos(uTilt) * D);
  vec3 fw = normalize(-cam);
  vec3 rt = normalize(cross(fw, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(rt, fw);
  vec3 v = normalize(fw + (q.x * rt + q.y * up) * (uSpan / D));
  vec3 p = cam;
  vec3 L = cross(p, v);
  float h2 = dot(L, L);
  vec3 col = vec3(0.0);
  float T = 1.0;
  float glow = 0.0;
  bool fell = false;
  for (int i = 0; i < STEPS; i++) {
    float r = length(p);
    if (r < 1.0) { fell = true; break; }
    float dt = clamp(0.045 * r, 0.012, 0.9);
    // Light bent round a Schwarzschild hole (radii of the horizon): r'' = -3/2 h^2 r / |r|^5.
    vec3 a = -1.5 * h2 * p / pow(r, 5.0);
    vec3 vn = v + a * dt;
    vec3 pn = p + vn * dt;
    if (p.y * pn.y < 0.0) {
      vec3 hit = mix(p, pn, p.y / (p.y - pn.y));
      float rr = length(hit.xz);
      if (rr > 2.6 && rr < 13.0) {
        float x = (rr - 2.6) / 10.4;
        // Bright at the inner edge, by the shadow, fading outwards: never a lit outer rim.
        float inner = pow(1.0 - x, 2.4);
        float ang = atan(hit.z, hit.x);
        float lanes = fbm(vec2(rr * 2.6, ang * 1.4)) * 0.7 + fbm(vec2(rr * 9.0, ang * 4.0)) * 0.3;
        vec3 c = mix(vec3(1.0, 0.8, 0.52), vec3(0.98, 0.5, 0.17), smoothstep(0.0, 0.3, x));
        c = mix(c, vec3(0.42, 0.19, 0.08), smoothstep(0.3, 1.0, x));
        // Calm: the side coming towards us only a little brighter.
        vec3 along = normalize(vec3(-hit.z, 0.0, hit.x));
        float doppler = 1.0 + 0.3 * dot(along, -v);
        float alpha = clamp(0.2 + 1.2 * inner, 0.0, 0.9) * (0.55 + 0.45 * lanes);
        alpha *= smoothstep(2.6, 3.1, rr) * (1.0 - smoothstep(10.5, 13.0, rr));
        col += T * alpha * c * (0.22 + 0.85 * inner) * (0.55 + 0.6 * lanes) * doppler;
        T *= 1.0 - alpha;
        if (T < 0.015) break;
      }
    }
    // Light skimming the photon sphere: the glow round the horizon.
    float s = (r - 1.55) * 3.2;
    glow += exp(-s * s) * dt * 0.16;
    p = pn;
    v = vn;
    if (r > 42.0 && dot(p, v) > 0.0) break;
  }
  col += T * vec3(1.0, 0.78, 0.5) * glow * 0.6;
  gl_FragColor = vec4(col, fell ? T : 0.0);
}`;

const SHOW_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const SHOW_FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
uniform float uTime, uReveal, uGain;
varying vec2 vUv;
vec2 turn(vec2 c, float a) { float s = sin(a), k = cos(a); return vec2(k * c.x - s * c.y, s * c.x + k * c.y); }
void main() {
  vec2 c = vUv - 0.5;
  float r = length(c);
  // The disk turns, slowly, faster inside: two phases of a small turn, crossfaded, so the
  // picture flows without drifting away from itself.
  float speed = 0.05 / (r + 0.12);
  float ph = fract(uTime * 0.05);
  float w = abs(ph * 2.0 - 1.0);
  vec4 a = texture2D(uMap, 0.5 + turn(c, speed * ph));
  vec4 b = texture2D(uMap, 0.5 + turn(c, speed * fract(ph + 0.5)));
  vec3 light = mix(a.rgb, b.rgb, w);
  float shadow = texture2D(uMap, vUv).a;
  // The edge of the quad never shows.
  float edge = 1.0 - smoothstep(0.42, 0.5, max(abs(c.x), abs(c.y)));
  gl_FragColor = vec4(light * uGain, shadow) * uReveal * edge;
}`;

export const blackhole: StageModule = {
  id: 'blackhole',
  owner: 'opus',
  async create({ renderer, mobile, reduced }) {
    const size = mobile ? 768 : 1024;
    const target = new THREE.WebGLRenderTarget(size, size, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      stencilBuffer: false,
    });
    target.texture.minFilter = THREE.LinearFilter;
    target.texture.magFilter = THREE.LinearFilter;
    const bake = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({
        vertexShader: BAKE_VERTEX,
        fragmentShader: BAKE_FRAGMENT,
        uniforms: { uTilt: { value: 0.17 }, uSpan: { value: SPAN } },
        defines: { STEPS: mobile ? 420 : 560 },
        depthTest: false,
        depthWrite: false,
      }),
    );
    bake.frustumCulled = false;
    const bakeScene = new THREE.Scene();
    bakeScene.add(bake);
    const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    // Ray traced once, in tiles, a frame apart, so no single draw holds the GPU for long.
    const before = renderer.getRenderTarget();
    const tiles = 4;
    const tile = size / tiles;
    for (let y = 0; y < tiles; y++) {
      for (let x = 0; x < tiles; x++) {
        target.scissor.set(x * tile, y * tile, tile, tile);
        target.scissorTest = true;
        renderer.setRenderTarget(target);
        renderer.render(bakeScene, flat);
      }
      await new Promise((done) => setTimeout(done, 0));
    }
    target.scissorTest = false;
    renderer.setRenderTarget(before);
    bake.geometry.dispose();
    (bake.material as THREE.Material).dispose();

    const uniforms = {
      uMap: { value: target.texture },
      uTime: { value: 0 },
      uReveal: { value: 0 },
      uGain: { value: 0.8 },
    };
    const quad = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({
        vertexShader: SHOW_VERTEX,
        fragmentShader: SHOW_FRAGMENT,
        uniforms,
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
      }),
    );
    quad.frustumCulled = false;
    quad.position.copy(CENTER);
    const group = new THREE.Group();
    group.add(quad);

    const kScale = knotIndex('scale');
    const kIn = knotIndex('dawnIn');
    const kDawn = knotIndex('dawn');
    const kPhoto = knotIndex('photograph');
    const Y = new THREE.Vector3(0, 1, 0);
    return {
      group,
      update(f) {
        const reveal =
          THREE.MathUtils.smoothstep(f.k, kScale - 0.12, kIn + 0.45) *
          (1 - THREE.MathUtils.smoothstep(f.k, kDawn + 0.45, kPhoto - 0.12));
        group.visible = reveal > 0.005;
        if (!group.visible) return;
        uniforms.uReveal.value = reveal;
        uniforms.uTime.value = reduced ? 0 : f.time;
        // Facing the camera, the disk level with the world, a little rolled as in the frame.
        const d = quad.position.distanceTo(f.camera.position);
        const half = (Math.tan(SHADOW_ANGLE) * d * SPAN) / 2.6;
        quad.scale.setScalar(half * 2);
        quad.up.copy(Y);
        quad.lookAt(f.camera.position);
        quad.rotateZ(-0.14);
      },
    };
  },
};
