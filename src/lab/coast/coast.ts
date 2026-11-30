/**
 * The coast at Alcantara: a low plateau of green scrub with clearings and a road to the pad,
 * red cliffs dropping to a beach, the surf, and the Atlantic out to the horizon.
 *
 * Local frame: y up, -z ahead, metres. The plateau is at y = 0, the sea at SEA_Y. The
 * traveller stands near the cliff edge. The shore runs ahead, then turns right around a bay:
 * across the water the red cliffs and the beach face him, the open sea lies beyond the far
 * headland on the right, and the pad stands on the plateau to the left.
 */
import * as THREE from 'three';
import { fbm } from '../earth/terrain';
import { tuftGeometry } from '../../start/grass';

export const SEA_Y = -32;
/** How far the traveller's rock stands above the plateau. */
export const OUTCROP = 24;
/** Where the traveller stands: on the plateau, a few metres from the cliff edge (set below). */
export const STAND = new THREE.Vector3(0, 0, -24);
/**
 * The pad, across the bay on the far cliffs, its lights over the water. Placed for the
 * picture, not the map: real places rarely frame well, so this one is arranged to.
 */
export const PAD_AT = new THREE.Vector3(200, 0, -770);

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The cliff edge, from behind the camera out to the far headland. Sea on its right. */
export const COAST: readonly [number, number][] = [
  [60, 400],
  [26, 60],
  [14, -60],
  [-14, -220],
  [-10, -420],
  [70, -600],
  [260, -720],
  [520, -760],
  [760, -820],
  [860, -1100],
  [820, -1800],
  [700, -4000],
];

/** Signed distance to the cliff edge: positive towards the sea, with a ragged line. */
export function seaward(x: number, z: number): number {
  let best = Infinity;
  let sign = 1;
  for (let i = 0; i < COAST.length - 1; i++) {
    const a = COAST[i];
    const b = COAST[i + 1];
    if (!a || !b) continue;
    const abx = b[0] - a[0];
    const abz = b[1] - a[1];
    const t = Math.max(
      0,
      Math.min(1, ((x - a[0]) * abx + (z - a[1]) * abz) / (abx * abx + abz * abz)),
    );
    const px = a[0] + abx * t;
    const pz = a[1] + abz * t;
    const d = Math.hypot(x - px, z - pz);
    if (d < best) {
      best = d;
      // Right of the direction of travel (a to b) is the sea.
      sign = abx * (z - a[1]) - abz * (x - a[0]) > 0 ? 1 : -1;
    }
  }
  return sign * best + (fbm(x * 0.012 + 3, z * 0.012, 3) - 0.5) * 40;
}

/**
 * The landscape: 'coast' (the plateau drops to the sea beside the traveller) or 'canyon' (no sea:
 * the plateau runs on past the pad and drops into the Chapada's valley).
 */
const LAND = { canyon: false };
export function enableCanyon(): void {
  LAND.canyon = true;
}
export let CANYON_FLOOR = -70;
/** How deep the ground falls past the rim (the falls need a deeper gorge). */
export function setCanyonFloor(y: number): void {
  CANYON_FLOOR = y;
}

/** Ground height: the plateau, the cliff, the beach, and the sea floor under the water. */
export function heightAt(x: number, z: number): number {
  const past = LAND.canyon ? canyonPast(x, z) : seaward(x, z);
  let h = (fbm(x * 0.01, z * 0.01, 4) - 0.5) * 5 + (fbm(x * 0.06, z * 0.06, 3) - 0.5) * 0.8;
  // Flat where we stand and around the pad.
  h *= smooth(10, 50, Math.hypot(x - STAND.x, z - STAND.z));
  h *= smooth(60, 120, Math.hypot(x - PAD_AT.x, z - PAD_AT.z));
  // The outcrop he stands on: a rock top above the plateau, the ground ramping down from it
  // towards the pad, so the eye runs from his feet down the slope to the world beyond.
  h += OUTCROP * (1 - smooth(9, 170, Math.hypot(x - STAND.x, z - STAND.z)));
  // The cliff: a steep red drop, then the beach sloping gently into the water.
  const cliff = smooth(0, 12 + fbm(x * 0.02, z * 0.02, 2) * 14, past);
  if (LAND.canyon) return h + (CANYON_FLOOR - h) * smooth(0, 60, past);
  const beach = SEA_Y + 2.5 - smooth(30, 120, past) * 14;
  return h + (beach - h) * cliff;
}

/** Canyon: metres past the rim, which runs across the view a little beyond the pad. */
function canyonPast(x: number, z: number): number {
  const dx = PAD_AT.x - STAND.x;
  const dz = PAD_AT.z - STAND.z;
  const len = Math.hypot(dx, dz);
  const along = ((x - STAND.x) * dx + (z - STAND.z) * dz) / len;
  return along - (len + 220) + (fbm(x * 0.006, z * 0.006, 3) - 0.5) * 160;
}

/** Colour of the ground: scrub green on the plateau, red-ochre cliffs, pale sand. */
function groundColor(x: number, z: number, h: number, slope: number, c: THREE.Color): void {
  const scrub = new THREE.Color(0x24331d).lerp(
    new THREE.Color(0x3a4a26),
    fbm(x * 0.03, z * 0.03, 3),
  );
  const dry = new THREE.Color(0x8a7d58);
  const cliff = new THREE.Color(0x9a4a2c);
  const sand = new THREE.Color(0xc9b48e);
  c.copy(scrub);
  // Clearings: dry grass around the pad, where we stand, and in patches.
  const clear = Math.max(
    1 - smooth(55, 90, Math.hypot(x - STAND.x, z - STAND.z)),
    1 - smooth(80, 125, Math.hypot(x - PAD_AT.x, z - PAD_AT.z)),
    smooth(0.62, 0.7, fbm(x * 0.004 + 9, z * 0.004, 3)),
  );
  // Dry grass is never one colour: straw, bare earth, darker tufts.
  const grain = fbm(x * 0.35, z * 0.35, 3);
  dry
    .lerp(new THREE.Color(0x5e5238), smooth(0.35, 0.7, grain))
    .lerp(new THREE.Color(0xa8986a), smooth(0.6, 0.85, fbm(x * 0.08 + 4, z * 0.08, 3)));
  c.lerp(dry, clear);
  if (h < -2) c.lerp(cliff, smooth(-2, -8, h) * smooth(0.25, 0.6, slope));
  if (h < SEA_Y + 6) c.lerp(sand, smooth(SEA_Y + 6, SEA_Y + 3, h));
}

export function createGround(): THREE.Mesh {
  const size = 9000;
  const seg = 480;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes['position'] as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const gx = pos.getX(i) / (size / 2);
    const gz = pos.getZ(i) / (size / 2);
    const x = Math.sign(gx) * Math.pow(Math.abs(gx), 2.6) * (size / 2);
    const z = Math.sign(gz) * Math.pow(Math.abs(gz), 2.6) * (size / 2);
    pos.setXYZ(i, x, heightAt(x, z), z);
  }
  geo.computeVertexNormals();
  const nor = geo.attributes['normal'] as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    groundColor(pos.getX(i), pos.getZ(i), pos.getY(i), 1 - nor.getY(i), c);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  addGroundDetail(material);
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  return mesh;
}

/** Scrub: thousands of low bushes, instanced, kept off the clearings and the road. */
export function createScrub(count = 7000): THREE.InstancedMesh {
  const base = new THREE.IcosahedronGeometry(1, 2);
  const p = base.attributes['position'] as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i));
    v.multiplyScalar(0.75 + 0.5 * fbm(v.x * 2 + 4, v.y * 2 + v.z * 1.7, 3));
    v.y = v.y * 0.65 + 0.35;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  base.computeVertexNormals();
  const mesh = new THREE.InstancedMesh(
    base,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }),
    count,
  );
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const col = new THREE.Color();
  const rnd = (i: number, k: number): number => {
    const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  let n = 0;
  for (let i = 0; n < count && i < count * 8; i++) {
    const r = 30 + Math.pow(rnd(i, 1), 1.4) * 900;
    const a = (rnd(i, 2) - 0.5) * 2.2;
    const x = Math.sin(a) * r;
    const z = -Math.cos(a) * r + 20;
    const h = heightAt(x, z);
    if (h < -1.5) continue;
    if (Math.hypot(x - STAND.x, z - STAND.z) < 60 + rnd(i, 3) * 25) continue;
    if (Math.hypot(x - PAD_AT.x, z - PAD_AT.z) < 95 + rnd(i, 4) * 30) continue;
    if (onRoad(x, z, 14)) continue;
    if (fbm(x * 0.004 + 9, z * 0.004, 3) > 0.64) continue;
    const s = 0.8 + Math.pow(rnd(i, 5), 2) * 2.4;
    q.setFromEuler(new THREE.Euler(0, rnd(i, 6) * 6.28, 0));
    m.compose(
      new THREE.Vector3(x, h - 0.3, z),
      q,
      new THREE.Vector3(s * (0.8 + rnd(i, 7) * 0.6), s, s),
    );
    mesh.setMatrixAt(n, m);
    col.setHSL(0.22 + rnd(i, 8) * 0.08, 0.35, 0.12 + rnd(i, 9) * 0.08);
    mesh.setColorAt(n, col);
    n++;
  }
  mesh.count = n;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** The road: from behind the camera, past the traveller, out to the pad. */
const ROAD: [number, number][] = [
  [-14, 40],
  [-16, -20],
  [-60, -170],
  [-120, -280],
  [PAD_AT.x + 25, PAD_AT.z + 40],
];

function onRoad(x: number, z: number, width: number): boolean {
  for (let i = 0; i < ROAD.length - 1; i++) {
    const a = ROAD[i];
    const b = ROAD[i + 1];
    if (!a || !b) continue;
    const abx = b[0] - a[0];
    const abz = b[1] - a[1];
    const t = Math.max(
      0,
      Math.min(1, ((x - a[0]) * abx + (z - a[1]) * abz) / (abx * abx + abz * abz)),
    );
    if (Math.hypot(x - (a[0] + abx * t), z - (a[1] + abz * t)) < width) return true;
  }
  return false;
}

export function createRoad(): THREE.Mesh {
  const pts = ROAD.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(pts);
  const steps = 160;
  const width = 7;
  const verts: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = curve.getPoint(t);
    const tan = curve.getTangent(t);
    const side = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
    for (const s of [-1, 1]) {
      const q = p.clone().addScaledVector(side, (s * width) / 2);
      verts.push(q.x, heightAt(q.x, q.z) + 0.06, q.z);
      uvs.push(s < 0 ? 0 : 1, (t * curve.getLength()) / width);
    }
    if (i < steps) {
      const k = i * 2;
      index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  // Asphalt with a dashed yellow centre line, drawn on a small canvas.
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 256;
  const g = cv.getContext('2d');
  if (g) {
    g.fillStyle = '#2c2d2f';
    g.fillRect(0, 0, 64, 256);
    g.fillStyle = '#c9a227';
    g.fillRect(30, 0, 4, 150);
    g.fillStyle = '#b8b8b0';
    g.fillRect(2, 0, 2, 256);
    g.fillRect(60, 0, 2, 256);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }));
  mesh.receiveShadow = true;
  return mesh;
}

const SEA_VERTEX = `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

/** The sea: wave normals from scrolling noise, a fresnel mix of deep water and the sky above. */
const SEA_FRAGMENT = `
uniform float uTime;
uniform vec3 uSun, uZenith, uHorizon, uGlow, uDeep, uFog;
uniform float uFogDensity;
varying vec3 vWorld;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 x) {
  vec2 i = floor(x); vec2 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float waves(vec2 p) {
  float h = 0.0, a = 0.5;
  vec2 d = vec2(0.8, 0.6);
  for (int i = 0; i < 6; i++) {
    h += a * noise(p + d * uTime * (0.6 + float(i) * 0.25));
    p = mat2(1.6, 1.2, -1.2, 1.6) * p;
    a *= 0.5;
  }
  return h;
}
vec3 skyColor(vec3 d) {
  float up = clamp(d.y, 0.0, 1.0);
  vec3 col = mix(uHorizon, uZenith, pow(up, 0.45));
  vec3 sh = normalize(vec3(uSun.x, 0.0, uSun.z));
  float anti = pow(max(-dot(normalize(vec3(d.x, 0.0, d.z)), sh), 0.0), 1.5);
  col += vec3(0.9, 0.45, 0.55) * 0.12 * anti * exp(-pow((d.y - 0.08) / 0.06, 2.0));
  float toward = max(dot(normalize(vec3(d.x, 0.0, d.z)), sh), 0.0);
  col += uGlow * exp(-max(d.y, 0.0) / 0.08) * 0.4 * pow(toward, 6.0);
  return col;
}
void main() {
  vec3 view = vWorld - cameraPosition;
  float dist = length(view);
  vec3 v = view / dist;
  vec2 p = vWorld.xz * 0.06;
  float e = 0.08;
  float h0 = waves(p);
  // Fade the bumps with distance so the far sea is smooth, not noisy.
  float k = 0.9 * smoothstep(3000.0, 200.0, dist);
  vec3 n = normalize(vec3(-(waves(p + vec2(e, 0.0)) - h0) / e * k, 1.0, -(waves(p + vec2(0.0, e)) - h0) / e * k));
  vec3 r = reflect(v, n);
  r.y = abs(r.y);
  float fres = 0.02 + 0.98 * pow(1.0 - max(dot(-v, n), 0.0), 5.0);
  vec3 col = mix(uDeep, skyColor(r), fres);
  float f = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
  col = mix(col, uFog, f);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createSea(opts: { sun: THREE.Vector3; fog: THREE.Color; fogDensity: number }) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: SEA_VERTEX,
    fragmentShader: SEA_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uSun: { value: opts.sun },
      uZenith: { value: new THREE.Color(0x0a1430) },
      uHorizon: { value: new THREE.Color(0x4a5878) },
      uGlow: { value: new THREE.Color(0xff8a4c) },
      uDeep: { value: new THREE.Color(0x061420) },
      uFog: { value: opts.fog },
      uFogDensity: { value: opts.fogDensity },
    },
  });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(30000, 30000, 1, 1), mat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = SEA_Y;
  return {
    object: sea,
    update(t: number) {
      const u = mat.uniforms['uTime'];
      if (u) u.value = t;
    },
  };
}

/** The surf: bands of foam along the beach, rolling in. */
const SURF_FRAGMENT = `
uniform float uTime;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 x) {
  vec2 i = floor(x); vec2 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  // vUv.y: 0 at the waterline, 1 out at sea. Lines of foam roll towards the shore.
  float y = vUv.y;
  float lines = 0.0;
  for (int i = 0; i < 3; i++) {
    float ph = fract(uTime * 0.07 + float(i) / 3.0);
    float at = 1.0 - ph;
    float w = 0.02 + 0.05 * ph;
    float br = noise(vec2(vUv.x * 160.0 + float(i) * 13.0, uTime * 0.3));
    lines += smoothstep(w, 0.0, abs(y - at)) * (0.4 + 0.6 * br) * sin(ph * 3.14159);
  }
  float wash = smoothstep(0.12, 0.0, y) * (0.5 + 0.5 * noise(vec2(vUv.x * 300.0, uTime * 0.5)));
  float a = clamp(lines + wash, 0.0, 1.0) * 0.75;
  gl_FragColor = vec4(vec3(0.82, 0.85, 0.88), a);
  #include <colorspace_fragment>
}`;

export function createSurf() {
  // Walk the shore: for points along the cliff line, step out to sea until the ground goes
  // under the water. That is the waterline; the foam band runs from it out to sea.
  const line: THREE.Vector3[] = [];
  for (let i = 0; i < COAST.length - 1; i++) {
    const a = COAST[i];
    const b = COAST[i + 1];
    if (!a || !b) continue;
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 12);
    for (let k = 0; k < n; k++) {
      const t = k / n;
      line.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * t, 0, a[1] + (b[1] - a[1]) * t));
    }
  }
  const verts: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  let along = 0;
  for (let i = 0; i < line.length; i++) {
    const p = line[i];
    const q = line[Math.min(i + 1, line.length - 1)];
    const o = line[Math.max(i - 1, 0)];
    if (!p || !q || !o) continue;
    const dir = q.clone().sub(o).normalize();
    const out = new THREE.Vector3(-dir.z, 0, dir.x);
    if (seaward(p.x + out.x * 10, p.z + out.z * 10) < seaward(p.x, p.z)) out.negate(); // towards the sea
    const w = p.clone();
    for (let k = 0; k < 60 && heightAt(w.x, w.z) > SEA_Y; k++) w.addScaledVector(out, 4);
    const far = w.clone().addScaledVector(out, 70);
    verts.push(w.x, SEA_Y + 0.15, w.z, far.x, SEA_Y + 0.15, far.z);
    along += i > 0 ? 12 : 0;
    uvs.push(along / 1500, 0, along / 1500, 1);
    if (i < line.length - 1) {
      const k = i * 2;
      index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(index);
  const mat = new THREE.ShaderMaterial({
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: SURF_FRAGMENT,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  return {
    object: mesh,
    update(t: number) {
      const u = mat.uniforms['uTime'];
      if (u) u.value = t;
    },
  };
}

/** Ships waiting off the coast: dark hulls with a few lights. */
export function createShips(): THREE.Group {
  const group = new THREE.Group();
  const hull = new THREE.MeshStandardMaterial({ color: 0x3a2622, roughness: 0.8 });
  const deck = new THREE.MeshStandardMaterial({ color: 0xb8b2a8, roughness: 0.7 });
  const light = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.4, 2.4) });
  for (const [x, z, len, rot] of [
    [-1800, -5200, 230, 0.3],
    [1400, -6800, 260, -0.2],
    [3200, -4300, 180, 0.1],
  ] as const) {
    const ship = new THREE.Group();
    const h = new THREE.Mesh(new THREE.BoxGeometry(len, 14, len * 0.16), hull);
    h.position.y = 4;
    ship.add(h);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(len * 0.08, 18, len * 0.14), deck);
    bridge.position.set(-len * 0.42, 18, 0);
    ship.add(bridge);
    for (const lx of [-len * 0.42, len * 0.45, 0]) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(2.2, 8, 6), light);
      l.position.set(lx, lx === -len * 0.42 ? 30 : 14, 0);
      ship.add(l);
    }
    ship.position.set(x, SEA_Y, z);
    ship.rotation.y = rot;
    group.add(ship);
  }
  return group;
}

/**
 * Dry grass around the low camera: instanced tufts, dense at the lens and thinning away,
 * swaying in the sea wind (a vertex shader bend that grows towards the tips).
 */
export function createGrass(count: number, center: THREE.Vector3, camera: THREE.Vector3) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  const time = { value: 0 };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms['uTime'] = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
#ifdef USE_INSTANCING
  vec3 root = instanceMatrix[3].xyz;
#else
  vec3 root = vec3(0.0);
#endif
  float gust = sin(uTime * 1.3 + root.x * 0.35 + root.z * 0.2) * 0.6 + sin(uTime * 2.9 + root.x * 1.1) * 0.25;
  float bend = transformed.y * transformed.y * 0.9;
  transformed.x += bend * (0.6 + gust);
  transformed.z += bend * 0.25 * gust;`,
      );
  };
  const mesh = new THREE.InstancedMesh(tuftGeometry(), mat, count);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const col = new THREE.Color();
  const rnd = (i: number, k: number): number => {
    const s = Math.sin(i * 91.7 + k * 271.3) * 43758.5453;
    return s - Math.floor(s);
  };
  let n = 0;
  for (let i = 0; n < count && i < count * 4; i++) {
    // Centred on the low camera, dense near the lens and thinning away from it.
    const r = 0.3 + Math.pow(rnd(i, 1), 1.7) * 70;
    const a = rnd(i, 2) * Math.PI * 2;
    const x = center.x + Math.sin(a) * r;
    const z = center.z - Math.cos(a) * r;
    // Not on the slab he stands on (a few tufts at its edge).
    if (Math.hypot(x - STAND.x, z - STAND.z) < 3.0) continue;
    // Nothing right against the lens (desktop and phone cameras): blades there turn into
    // giant stripes.
    if (Math.hypot(x - camera.x, z - camera.z) < 2.5) continue;
    if (heightAt(x, z) < -0.6) continue;
    // Denser in soft patches, never in hard-edged blocks.
    if (rnd(i, 9) > 0.25 + 0.75 * smooth(0.3, 0.7, fbm(x * 0.15, z * 0.15, 3))) continue;
    const s = 0.45 + rnd(i, 3) * 0.55;
    q.setFromEuler(
      new THREE.Euler((rnd(i, 4) - 0.5) * 0.3, rnd(i, 5) * 6.28, (rnd(i, 6) - 0.5) * 0.3),
    );
    m.compose(
      new THREE.Vector3(x, heightAt(x, z) - 0.02, z),
      q,
      new THREE.Vector3(s, s * (0.8 + rnd(i, 10) * 0.5), s),
    );
    mesh.setMatrixAt(n, m);
    // Straw, from grey-gold to pale, a few greener tufts.
    const green = rnd(i, 11) < 0.12;
    col.setHSL(
      green ? 0.17 : 0.1 + rnd(i, 7) * 0.035,
      green ? 0.25 : 0.38,
      0.42 + rnd(i, 8) * 0.22,
    );
    mesh.setColorAt(n, col);
    n++;
  }
  mesh.count = n;
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return {
    object: mesh,
    update(t: number) {
      time.value = t;
    },
  };
}

/**
 * Fine detail on the ground up close: grains, small dark patches and pale sandy spots, with
 * a slight relief, all in world space and fading out with distance. Patches the standard
 * material so lighting and shadows stay as they are.
 */
export function addGroundDetail(mat: THREE.MeshStandardMaterial): void {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGroundWorld;')
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvGroundWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vGroundWorld;
float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gNoise(vec2 x) {
  vec2 i = floor(x); vec2 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1, 0)), f.x), mix(gHash(i + vec2(0, 1)), gHash(i + vec2(1, 1)), f.x), f.y);
}
float gFbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * gNoise(p); p *= 2.13; a *= 0.5; } return s; }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  float gDist = length(vGroundWorld - cameraPosition);
  float gNear = 1.0 - smoothstep(8.0, 60.0, gDist);
  vec2 gp = vGroundWorld.xz;
  float patches = gFbm(gp * 0.6);
  float grains = gNoise(gp * 18.0) * 0.6 + gNoise(gp * 55.0) * 0.4;
  vec3 detail = mix(vec3(0.72, 0.62, 0.5), vec3(1.25, 1.12, 0.92), smoothstep(0.35, 0.75, patches));
  detail *= 0.82 + 0.36 * grains;
  diffuseColor.rgb *= mix(vec3(1.0), detail, gNear);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
  {
    float h = gFbm(vGroundWorld.xz * 3.0) * 0.06 + gNoise(vGroundWorld.xz * 22.0) * 0.012;
    vec3 dpx = dFdx(vGroundWorld); vec3 dpy = dFdy(vGroundWorld);
    float dhx = dFdx(h); float dhy = dFdy(h);
    vec3 r1 = cross(dpy, normal); vec3 r2 = cross(normal, dpx);
    float det = dot(dpx, r1);
    vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
    float near = 1.0 - smoothstep(8.0, 40.0, length(vGroundWorld - cameraPosition));
    normal = normalize(mix(normal, normalize(abs(det) * normal - grad), 0.8 * near));
  }`,
      );
  };
}

/** Pebbles and small stones near the lens (Poly Haven scans, CC0), instanced. */
export async function createPebbles(
  load: (url: string) => Promise<{ scene: THREE.Object3D }>,
  camera: THREE.Vector3,
): Promise<THREE.Group> {
  const group = new THREE.Group();
  const gltf = await load('/models/lab/namaqualand_rocks_01/namaqualand_rocks_01.gltf');
  const meshes: THREE.Mesh[] = [];
  gltf.scene.traverse((o) => {
    if (o instanceof THREE.Mesh) meshes.push(o);
  });
  const rnd = (i: number, k: number): number => {
    const s = Math.sin(i * 47.3 + k * 199.1) * 43758.5453;
    return s - Math.floor(s);
  };
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (const [k, mesh] of meshes.entries()) {
    const count = 90;
    const inst = new THREE.InstancedMesh(mesh.geometry, mesh.material, count);
    let n = 0;
    for (let i = 0; n < count && i < count * 6; i++) {
      const r = 2 + Math.pow(rnd(i, k + 1), 1.8) * 30;
      const a = (rnd(i, k + 7) - 0.5) * 2.6;
      const x = STAND.x + 2 + Math.sin(a) * r;
      const z = STAND.z + 6 - Math.cos(a) * r;
      if (heightAt(x, z) < -0.6 || Math.hypot(x - STAND.x, z - STAND.z) < 0.8) continue;
      if (Math.hypot(x - camera.x, z - camera.z) < 3) continue;
      const s = 0.3 + Math.pow(rnd(i, k + 3), 3) * 1.1;
      q.setFromEuler(new THREE.Euler(0, rnd(i, k + 5) * 6.28, 0));
      m.compose(new THREE.Vector3(x, heightAt(x, z) - 0.01 * s, z), q, new THREE.Vector3(s, s, s));
      inst.setMatrixAt(n++, m);
    }
    inst.count = n;
    inst.castShadow = true;
    inst.receiveShadow = true;
    group.add(inst);
  }
  return group;
}

// Put the traveller five metres back from the edge, wherever the ragged line falls.
for (let x = -40; x < 80; x += 0.25) {
  if (seaward(x, STAND.z) > -5) {
    STAND.x = x;
    break;
  }
}

/**
 * The rock under his feet: a slab of the Chapada's grey-ochre sandstone, cracked into plates,
 * a few centimetres proud of the ground.
 */
export function createSlab(): THREE.Mesh {
  const N = 64;
  const pos: number[] = [];
  const index: number[] = [];
  const y = heightAt(STAND.x, STAND.z) + 0.12;
  pos.push(STAND.x, y, STAND.z);
  for (let k = 0; k <= N; k++) {
    const a = (k / N) * Math.PI * 2;
    const r = 3.4 * (0.8 + 0.4 * fbm(Math.cos(a) * 1.5 + 4, Math.sin(a) * 1.5, 3));
    const x = STAND.x + Math.cos(a) * r;
    const z = STAND.z + Math.sin(a) * r;
    pos.push(x, Math.min(y, heightAt(x, z) + 0.12), z);
    if (k < N) index.push(0, k + 2, k + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: 0x6e5c4a, roughness: 0.95 });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSlab;')
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvSlab = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vSlab;
vec2 sHash(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
// Distance to the nearest crack between plates (a Voronoi edge).
float cracks(vec2 x) {
  vec2 n = floor(x); vec2 f = fract(x); float d1 = 8.0, d2 = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j)); vec2 o = sHash(n + g); vec2 r = g + o - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
  }
  return sqrt(d2) - sqrt(d1);
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  float c = cracks(vSlab.xz * 1.3 + vec2(sin(vSlab.z * 2.1), cos(vSlab.x * 1.7)) * 0.25);
  float plate = sHash(floor(vSlab.xz * 1.3)).x;
  diffuseColor.rgb *= (0.8 + 0.35 * plate) * mix(0.35, 1.0, smoothstep(0.0, 0.06, c));
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.7, 0.8, 0.65), smoothstep(0.1, 0.0, c) * 0.5);`,
      );
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}
