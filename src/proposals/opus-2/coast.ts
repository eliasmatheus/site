/**
 * The coastal night: a black bay, the rock he stands on, the land ahead with the town lights on
 * the shore and their reflections, and the low hills behind. Lit by nothing but a moonless sky
 * and, when he passes, by his own lamp.
 */
import * as THREE from 'three';

/** Height of the land at (x, z); below 0 is sea floor. */
export function landHeight(x: number, z: number): number {
  const shore = -92 + 62 * smoothstep(70, 260, Math.abs(x));
  const inland = shore - z; // metres past the shore line
  const rise =
    inland < 0 ? inland * 0.08 : Math.min(3.2, inland * 0.22) + Math.max(0, inland - 110) * 0.09;
  const hills =
    Math.max(0, inland - 40) *
    0.004 *
    (14 * fbm2(x * 0.006, z * 0.006) + 6 * fbm2(x * 0.02 + 7, z * 0.02 - 3));
  // The church's plateau, flat around the nave.
  const pad = 1 - smoothstep(26, 44, Math.hypot(x / 1.3, z + 140));
  const h = rise + hills * 9;
  return h * (1 - pad) + 1 * pad;
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function noise2(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2(x: number, y: number): number {
  let s = 0;
  let a = 0.5;
  for (let i = 0; i < 4; i++) {
    s += a * noise2(x, y);
    x *= 2.1;
    y *= 2.1;
    a *= 0.5;
  }
  return s;
}

const SEA_VERTEX = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const SEA_FRAGMENT = /* glsl */ `
uniform float uTime, uFogDensity, uGlitter;
uniform vec3 uFogColor, uSky, uHorizon;
uniform vec3 uLampPos, uLampDir, uLampColor;
uniform float uLamp;
varying vec3 vWorld;

float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), u.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), u.x), u.y);
}
float waves(vec2 p) {
  float t = uTime;
  float h = 0.0;
  h += 0.5 * n2(p * 0.18 + vec2(t * 0.05, t * 0.03));
  h += 0.25 * n2(p * 0.47 + vec2(-t * 0.09, t * 0.06));
  h += 0.14 * n2(p * 1.3 + vec2(t * 0.16, -t * 0.12));
  h += 0.07 * n2(p * 3.1 + vec2(-t * 0.3, t * 0.21));
  h += 0.03 * n2(p * 7.7 + vec2(t * 0.5, t * 0.4));
  return h;
}

void main() {
  vec2 p = vWorld.xz;
  float e = 0.06;
  float hx = waves(p + vec2(e, 0.0)) - waves(p - vec2(e, 0.0));
  float hz = waves(p + vec2(0.0, e)) - waves(p - vec2(0.0, e));
  vec3 n = normalize(vec3(-hx / (2.0 * e) * 0.55, 1.0, -hz / (2.0 * e) * 0.55));
  vec3 v = normalize(cameraPosition - vWorld);
  float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  vec3 r = reflect(-v, n);
  vec3 col = mix(uSky, uHorizon, pow(1.0 - clamp(r.y, 0.0, 1.0), 6.0)) * fres;
  col += vec3(0.002, 0.003, 0.005);

  // The lamp: its cone on the water, and its glitter on every facet turned to the eye.
  vec3 toL = uLampPos - vWorld;
  float dist = length(toL);
  vec3 l = toL / dist;
  float cone = smoothstep(0.82, 0.97, dot(-l, uLampDir));
  float fall = 1.0 / (1.0 + dist * dist * 0.02);
  vec3 hlf = normalize(l + v);
  float spec = pow(max(dot(n, hlf), 0.0), 220.0) * 18.0 + pow(max(dot(n, hlf), 0.0), 30.0) * 0.6;
  col += uLampColor * uLamp * fall * (0.25 * cone * max(n.y, 0.0) + spec * (0.15 + 0.85 * cone)) * uGlitter;
  // A wide soft glow of the lamp on the water, for when the cone faces away.
  col += uLampColor * uLamp * uGlitter * pow(max(dot(n, hlf), 0.0), 8.0) * 0.012 / (1.0 + dist * 0.15);

  float fd = length(cameraPosition - vWorld);
  float f = 1.0 - exp(-(uFogDensity * fd) * (uFogDensity * fd));
  col = mix(col, uFogColor, f);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

const LIGHT_VERTEX = /* glsl */ `
attribute float aSize;
attribute float aSeed;
attribute vec3 aColor;
uniform float uPx, uTime, uFogDensity;
varying vec3 vCol;
varying float vA;
varying float vStreak;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float d = -mv.z;
  float tw = 0.75 + 0.25 * sin(uTime * (1.3 + aSeed * 2.0) + aSeed * 40.0);
  // The cold one flickers like a screen.
  if (aSeed > 0.995) tw = 0.7 + 0.3 * step(0.5, fract(sin(floor(uTime * 9.0)) * 43758.5));
  vCol = aColor * tw;
  float fz = uFogDensity * max(d, 0.0) * 0.4;
  vA = exp(-fz * fz) * 1.6;
  vStreak = aSize < 0.0 ? 1.0 : 0.0;
  gl_PointSize = uPx * abs(aSize) * clamp(420.0 / d, 1.6, 12.0);
}`;

const LIGHT_FRAGMENT = /* glsl */ `
varying vec3 vCol;
varying float vA;
varying float vStreak;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float a;
  if (vStreak > 0.5) {
    // A reflection: a thin broken vertical streak.
    a = exp(-(q.x / 0.06) * (q.x / 0.06)) * smoothstep(0.5, 0.0, abs(q.y)) * 0.5;
  } else {
    a = (exp(-dot(q, q) * 26.0) + 0.25 * exp(-dot(q, q) * 6.0)) * smoothstep(0.5, 0.3, length(q));
  }
  gl_FragColor = vec4(vCol * a * vA, 1.0);
}`;

export interface Coast {
  group: THREE.Group;
  update(o: {
    time: number;
    camera: THREE.Camera;
    fogDensity: number;
    fogColor: THREE.Color;
    lampPos: THREE.Vector3;
    lampDir: THREE.Vector3;
    lampColor: THREE.Color;
    lamp: number;
    sea: number;
  }): void;
}

export function createCoast(pixelRatio: number, mobile: boolean): Coast {
  const group = new THREE.Group();

  // The sea: a disc that travels with the camera, so it never ends.
  const seaUniforms = {
    uTime: { value: 0 },
    uFogDensity: { value: 0.01 },
    uGlitter: { value: 1 },
    uFogColor: { value: new THREE.Color() },
    uSky: { value: new THREE.Color(0x05070d) },
    uHorizon: { value: new THREE.Color(0x0e131d) },
    uLampPos: { value: new THREE.Vector3() },
    uLampDir: { value: new THREE.Vector3(0, -1, 0) },
    uLampColor: { value: new THREE.Color() },
    uLamp: { value: 1 },
  };
  const sea = new THREE.Mesh(
    new THREE.CircleGeometry(700, 64).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      vertexShader: SEA_VERTEX,
      fragmentShader: SEA_FRAGMENT,
      uniforms: seaUniforms,
    }),
  );
  sea.frustumCulled = false;
  group.add(sea);

  // The land: one sheet, dark earth, only his lamp ever lights it.
  const W = 900;
  const D = 620;
  const seg = mobile ? [150, 110] : [240, 170];
  const land = new THREE.PlaneGeometry(W, D, seg[0], seg[1]).rotateX(-Math.PI / 2);
  land.translate(0, 0, -D / 2 + 10);
  const pos = land.attributes['position'] as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, landHeight(x, z));
  }
  land.computeVertexNormals();
  const landMesh = new THREE.Mesh(
    land,
    new THREE.MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.96, metalness: 0 }),
  );
  group.add(landMesh);

  // The rock he stands on, and a few around it in the water.
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x2a2b2e, roughness: 0.55 });
  const rock = (r: number, x: number, y: number, z: number, seed: number): void => {
    const g = new THREE.IcosahedronGeometry(r, 3);
    const p = g.attributes['position'] as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const k =
        1 +
        0.28 * (fbm2(v.x * 0.9 + seed, v.z * 0.9 - seed) - 0.5) +
        0.12 * (noise2(v.y * 2.3 + seed, v.x * 2.1) - 0.5);
      v.multiplyScalar(k);
      v.y *= 0.62;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, rockMat);
    m.position.set(x, y, z);
    m.rotation.y = seed;
    group.add(m);
  };
  rock(1.25, 0, 0.32, 0.1, 1.3);
  rock(0.9, -1.6, -0.1, 1.2, 4.1);
  rock(0.7, 1.7, -0.15, -0.9, 2.2);
  rock(1.6, -6, -0.4, -4, 7.7);
  rock(1.1, 7.5, -0.3, -9, 3.3);
  rock(0.8, -3.2, -0.2, 6.5, 5.5);

  // Town lights along the shore, mostly to the left, a few up the hills; one of them is a
  // screen, cold and flickering. Each light on the water has its streak.
  const lights: number[] = [];
  const sizes: number[] = [];
  const seeds: number[] = [];
  const colors: number[] = [];
  const warm = new THREE.Color(1.0, 0.62, 0.3);
  const cold = new THREE.Color(0.55, 0.75, 1.0);
  let rnd = 7;
  const rand = (): number => {
    rnd = (rnd * 16807) % 2147483647;
    return rnd / 2147483647;
  };
  for (let i = 0; i < 160; i++) {
    const left = rand() < 0.72;
    const x = left ? -380 + rand() * 330 : 60 + rand() * 320;
    const shore = -92 + 62 * smoothstep(70, 260, Math.abs(x));
    const z = shore - 6 - rand() * (rand() < 0.75 ? 30 : 200);
    if (Math.hypot(x / 1.3, z + 140) < 46) continue;
    const y = landHeight(x, z) + 1.2 + rand() * 2;
    const c = warm.clone().multiplyScalar(0.7 + rand() * 1.4);
    const seed = rand() * 0.99;
    lights.push(x, y, z);
    sizes.push(1.4 + rand() * 1.8);
    seeds.push(seed);
    colors.push(c.r, c.g, c.b);
    // Reflections: only for lights near the water.
    if (z > shore - 14) {
      lights.push(x, 0.1, z + (shore - z) * 2 + 4);
      sizes.push(-(6 + rand() * 6));
      seeds.push(seed);
      colors.push(c.r * 0.5, c.g * 0.5, c.b * 0.5);
    }
  }
  // The screen in a window by the water, the first light he remembers.
  lights.push(-58, 3.4, -96);
  sizes.push(1.4);
  seeds.push(0.999);
  colors.push(cold.r * 1.6, cold.g * 1.6, cold.b * 1.6);
  lights.push(-58, 0.1, -86);
  sizes.push(-6);
  seeds.push(0.999);
  colors.push(cold.r * 0.4, cold.g * 0.4, cold.b * 0.4);

  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(lights, 3));
  lg.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  lg.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
  lg.setAttribute('aColor', new THREE.Float32BufferAttribute(colors, 3));
  const lightUniforms = {
    uPx: { value: pixelRatio },
    uTime: { value: 0 },
    uFogDensity: { value: 0.01 },
  };
  const townLights = new THREE.Points(
    lg,
    new THREE.ShaderMaterial({
      vertexShader: LIGHT_VERTEX,
      fragmentShader: LIGHT_FRAGMENT,
      uniforms: lightUniforms,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    }),
  );
  townLights.frustumCulled = false;
  group.add(townLights);

  return {
    group,
    update(o) {
      sea.position.set(o.camera.position.x, 0, o.camera.position.z);
      seaUniforms.uTime.value = o.time;
      seaUniforms.uFogDensity.value = o.fogDensity;
      seaUniforms.uFogColor.value.copy(o.fogColor);
      seaUniforms.uLampPos.value.copy(o.lampPos);
      seaUniforms.uLampDir.value.copy(o.lampDir);
      seaUniforms.uLampColor.value.copy(o.lampColor);
      seaUniforms.uLamp.value = o.lamp;
      seaUniforms.uGlitter.value = o.sea;
      lightUniforms.uTime.value = o.time;
      lightUniforms.uFogDensity.value = o.fogDensity;
      // High above, the ground is under the cloud: skip it.
      const high = o.camera.position.y > 70;
      group.visible = !high;
    },
  };
}
