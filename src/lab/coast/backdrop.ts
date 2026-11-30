/**
 * A composed Brazil behind the traveller: not one place, a set built from several, stacked in
 * depth so a long lens fills the frame with world.
 *
 * - Far: layered ridges of the Serra (Minas, the Mantiqueira, the Serra do Mar), each paler
 *   with distance, the way haze stacks mountains.
 * - Granite domes rising straight from the sea, in the shape of Rio's coast.
 * - City lights along the foot of the hills and the shore (São Paulo, Rio at night).
 * - White dunes with green lagoons between them (the Lençóis, in Maranhão, next door to
 *   Alcântara), and coconut palms along the shore.
 * - Close to the lens, a flowering yellow ipê framing the shot.
 *
 * Shapes only, no landmarks: no statue, no building anyone owns. Everything is placed relative
 * to the camera, so the set stays composed whatever the lens.
 */
import * as THREE from 'three';
import { fbm } from '../earth/terrain';

export interface Frame {
  /** Camera position. */
  eye: THREE.Vector3;
  /** Unit vectors: forward (flat), right (flat). */
  forward: THREE.Vector3;
  right: THREE.Vector3;
  /** Height of the sea. */
  seaY: number;
  /** Colours: the sky at the horizon (haze) and the dark of the night land. */
  haze: THREE.Color;
  /** Direction of the last light (the Sun under the horizon, lifted a little). */
  glow: THREE.Vector3;
}

/** A point `d` metres ahead and `x` to the right of the camera, at height `y`. */
const at = (f: Frame, d: number, x: number, y: number): THREE.Vector3 =>
  f.eye.clone().setY(0).addScaledVector(f.forward, d).addScaledVector(f.right, x).setY(y);

const RIDGE_VERTEX = `
varying float vH;
varying float vX;
void main() {
  vH = uv.y;
  vX = uv.x;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** A ridge: dark at the crest, melting into mist at its foot; paler with distance. */
const RIDGE_FRAGMENT = `
uniform vec3 uDark, uHaze;
uniform float uFar;
varying float vH;
varying float vX;
float rh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rn(vec2 x) { vec2 i = floor(x); vec2 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(rh(i), rh(i + vec2(1, 0)), f.x), mix(rh(i + vec2(0, 1)), rh(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec3 col = mix(uDark, uHaze, uFar);
  // Faces and gullies: light and dark streaks running down the slopes, softer far away.
  float faces = rn(vec2(vX * 260.0, vH * 3.0)) * 0.6 + rn(vec2(vX * 900.0, vH * 9.0)) * 0.4;
  col *= mix(1.0, 0.7 + 0.6 * faces, 1.0 - uFar * 0.8);
  // Mist pooling in the valleys at the foot.
  col = mix(col, uHaze, smoothstep(0.55, 0.0, vH) * (0.35 + 0.4 * uFar));
  // A faint light along the crest from the glow behind the camera.
  col += vec3(0.05, 0.04, 0.06) * smoothstep(0.85, 1.0, vH) * (1.0 - uFar);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

function ridge(
  f: Frame,
  d: number,
  width: number,
  height: number,
  seed: number,
  far: number,
  dark: THREE.Color,
): THREE.Mesh {
  const steps = 400;
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = (t - 0.5) * width;
    // Peaks and saddles: ridged noise for crests, a slow swell under it.
    const r = 1 - Math.abs(fbm(t * 7 + seed, seed * 1.7, 5) * 2 - 1);
    const h = height * (0.2 + 0.35 * fbm(t * 2.6 + seed * 3, 1.3, 3) + 0.65 * Math.pow(r, 3));
    const top = at(f, d, x, f.seaY + h);
    const bottom = at(f, d, x, f.seaY - 20);
    pos.push(bottom.x, bottom.y, bottom.z, top.x, top.y, top.z);
    uv.push(t, 0, t, 1);
    if (i < steps) {
      const k = i * 2;
      index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  const mat = new THREE.ShaderMaterial({
    vertexShader: RIDGE_VERTEX,
    fragmentShader: RIDGE_FRAGMENT,
    uniforms: { uDark: { value: dark }, uHaze: { value: f.haze }, uFar: { value: far } },
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -1;
  return mesh;
}

/** A granite dome: steep, rounded, streaked with rain lines; dark on the side away from the glow. */
function dome(
  f: Frame,
  d: number,
  x: number,
  height: number,
  radius: number,
  lean: number,
): THREE.Mesh {
  const profile: THREE.Vector2[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    // From a wide foot to a high rounded top.
    const r = radius * Math.pow(1 - t, 0.42) * (1 + 0.08 * Math.sin(t * 9));
    profile.push(new THREE.Vector2(Math.max(0.01, r), t * height));
  }
  const geo = new THREE.LatheGeometry(profile, 48);
  geo.computeVertexNormals();
  const mat = new THREE.ShaderMaterial({
    vertexShader: `
varying vec3 vN; varying vec3 vP; varying float vH;
void main() {
  vN = normalize(mat3(modelMatrix) * normal);
  vP = position;
  vH = position.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: `
uniform vec3 uHaze; uniform float uHeight;
varying vec3 vN; varying vec3 vP; varying float vH;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 x) { vec2 i = floor(x); vec2 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float a = atan(vP.z, vP.x);
  // Rain streaks running down the rock, a few dark patches of vegetation at the foot.
  float streak = noise(vec2(a * 40.0, vH * 0.01)) * 0.5 + noise(vec2(a * 140.0, vH * 0.04)) * 0.5;
  vec3 rock = mix(vec3(0.035, 0.04, 0.05), vec3(0.08, 0.082, 0.095), streak);
  rock = mix(vec3(0.03, 0.06, 0.04), rock, smoothstep(0.08, 0.3, vH / uHeight));
  float lit = 0.55 + 0.45 * max(dot(normalize(vN), normalize(vec3(-0.4, 0.5, 0.8))), 0.0);
  vec3 col = rock * lit;
  col = mix(col, uHaze * 0.8, 0.08 + 0.3 * smoothstep(0.25, 0.0, vH / uHeight));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`,
    uniforms: { uHaze: { value: f.haze }, uHeight: { value: height } },
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(at(f, d, x, f.seaY - 5));
  mesh.rotation.z = lean;
  mesh.scale.z = 0.75;
  mesh.rotation.y = Math.atan2(f.forward.x, f.forward.z);
  return mesh;
}

/** City lights: warm points strung along a band of the far land, some twinkling. */
function cityLights(
  f: Frame,
  groups: { d: number; x0: number; x1: number; y: number; n: number; depth: number }[],
) {
  const pos: number[] = [];
  const seed: number[] = [];
  let k = 0;
  for (const g of groups) {
    for (let i = 0; i < g.n; i++, k++) {
      const r = (j: number): number => {
        const s = Math.sin(k * 12.9898 + j * 78.233) * 43758.5453;
        return s - Math.floor(s);
      };
      // Denser in clusters (towns), thinner between.
      const x = g.x0 + (g.x1 - g.x0) * (r(1) * 0.7 + (0.3 * Math.round(r(2) * 6)) / 6);
      const p = at(f, g.d + (r(3) - 0.5) * g.depth, x, g.y + r(4) * r(4) * 160);
      pos.push(p.x, p.y, p.z);
      seed.push(r(5));
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    vertexShader: `
attribute float aSeed; uniform float uTime; varying float vA; varying float vWarm;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = 1.6 + aSeed * 1.8;
  vA = 0.55 + 0.45 * sin(uTime * (0.6 + aSeed * 2.0) + aSeed * 40.0) * step(0.8, aSeed);
  vA = mix(0.7, vA, step(0.8, aSeed));
  vWarm = aSeed;
}`,
    fragmentShader: `
varying float vA; varying float vWarm;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  vec3 c = mix(vec3(1.0, 0.72, 0.4), vec3(1.0, 0.9, 0.75), vWarm);
  gl_FragColor = vec4(c * vA * 1.6 * (1.0 - smoothstep(0.3, 1.0, d)), 1.0);
}`,
    uniforms: { uTime: { value: 0 } },
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return {
    object: points,
    update(t: number) {
      const u = mat.uniforms['uTime'];
      if (u) u.value = t;
    },
  };
}

/** White dunes with lagoons between them: smooth, wind-shaped mounds and flat green-blue water. */
function dunes(
  f: Frame,
  d0: number,
  d1: number,
  x0: number,
  x1: number,
  baseY: number,
): THREE.Group {
  const group = new THREE.Group();
  const sand = new THREE.MeshStandardMaterial({ color: 0xe9e2d2, roughness: 0.95 });
  const lagoon = new THREE.MeshStandardMaterial({
    color: 0x1d5a5a,
    roughness: 0.15,
    metalness: 0.2,
  });
  const geo = new THREE.SphereGeometry(1, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  for (let i = 0; i < 26; i++) {
    const r = (j: number): number => {
      const s = Math.sin(i * 91.3 + j * 17.7) * 43758.5453;
      return s - Math.floor(s);
    };
    const d = d0 + (d1 - d0) * r(1);
    const x = x0 + (x1 - x0) * r(2);
    const m = new THREE.Mesh(geo, sand);
    const len = 50 + r(3) * 110;
    m.scale.set(len, 8 + r(4) * 16, len * (0.35 + r(5) * 0.3));
    m.position.copy(at(f, d, x, baseY - 2));
    m.rotation.y = 0.6 + r(6) * 0.4;
    m.receiveShadow = true;
    group.add(m);
    if (r(7) < 0.55) {
      const pool = new THREE.Mesh(new THREE.CircleGeometry(1, 32), lagoon);
      pool.rotation.x = -Math.PI / 2;
      pool.scale.set(25 + r(8) * 40, 12 + r(9) * 20, 1);
      pool.position.copy(at(f, d + 40, x + 30, baseY - 0.5));
      group.add(pool);
    }
  }
  return group;
}

/** A coconut palm: a leaning, curved trunk and a crown of drooping fronds. */
function palm(height: number, lean: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3d30, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x1f3a1d,
    roughness: 0.8,
    side: THREE.DoubleSide,
  });
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    pts.push(new THREE.Vector3(Math.sin(lean) * height * t * t, height * t, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, height * 0.022, 6), trunkMat));
  const top = pts[pts.length - 1] ?? new THREE.Vector3();
  for (let k = 0; k < 11; k++) {
    const a = (k / 11) * Math.PI * 2 + seed;
    const leaf = new THREE.PlaneGeometry(height * 0.42, height * 0.07, 6, 1);
    const p = leaf.attributes['position'] as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + height * 0.21;
      // Arched, drooping towards the tip.
      p.setXYZ(i, x, -Math.pow(x / (height * 0.42), 2) * height * 0.22 + x * 0.25, p.getY(i));
    }
    leaf.computeVertexNormals();
    const m = new THREE.Mesh(leaf, leafMat);
    m.position.copy(top);
    m.rotation.y = a;
    g.add(m);
  }
  return g;
}

/** A yellow ipê in full bloom: a dark crooked trunk and a crown of yellow blossom clusters. */
function ipe(height: number): THREE.Group {
  const g = new THREE.Group();
  const bark = new THREE.MeshStandardMaterial({ color: 0x2a221c, roughness: 0.9 });
  const branch = (from: THREE.Vector3, to: THREE.Vector3, r: number): void => {
    const len = from.distanceTo(to);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.6, r, len, 6), bark);
    m.position.copy(from).add(to).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
    g.add(m);
  };
  const fork = new THREE.Vector3(0.3, height * 0.45, 0);
  branch(new THREE.Vector3(0, 0, 0), fork, height * 0.035);
  const tips: THREE.Vector3[] = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const tip = fork
      .clone()
      .add(
        new THREE.Vector3(
          Math.cos(a) * height * 0.32,
          height * (0.32 + (k % 3) * 0.08),
          Math.sin(a) * height * 0.22,
        ),
      );
    branch(fork, tip, height * 0.018);
    tips.push(tip);
  }
  // Blossom clusters: many small warm-yellow blobs around the branch tips.
  const bloom = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ color: 0xf7d23a, roughness: 0.6, emissive: 0x4a3600 }),
    3600,
  );
  const m4 = new THREE.Matrix4();
  let n = 0;
  for (const tip of tips) {
    for (let i = 0; i < 600; i++) {
      const s = Math.sin(n * 12.9898) * 43758.5453;
      const r1 = s - Math.floor(s);
      const s2 = Math.sin(n * 78.233) * 12345.678;
      const r2 = s2 - Math.floor(s2);
      const s3 = Math.sin(n * 39.12) * 9876.54;
      const r3 = s3 - Math.floor(s3);
      const p = tip
        .clone()
        .add(
          new THREE.Vector3(
            (r1 - 0.5) * height * 0.34,
            (r2 - 0.4) * height * 0.2,
            (r3 - 0.5) * height * 0.3,
          ),
        );
      const sc = height * (0.006 + r2 * 0.01);
      m4.compose(p, new THREE.Quaternion(), new THREE.Vector3(sc, sc, sc));
      bloom.setMatrixAt(n++, m4);
    }
  }
  bloom.count = n;
  g.add(bloom);
  return g;
}

export function createBackdrop(f: Frame) {
  const group = new THREE.Group();
  const dark = new THREE.Color(0x0c1424);
  // Ranges, back to front: the far Serra, the near hills of Minas.
  for (const [d, width, height, seed, far] of [
    [15000, 18000, 3200, 3.1, 0.72],
    [11000, 14000, 2300, 7.4, 0.5],
    [7800, 10000, 1500, 1.9, 0.3],
    [5200, 7000, 820, 5.2, 0.14],
  ] as const) {
    group.add(ridge(f, d, width, height, seed, far, dark));
  }
  // Granite domes from the sea, right of the pad (the Rio coast).
  group.add(dome(f, 2800, 760, 520, 230, 0.05));
  group.add(dome(f, 3300, 1150, 360, 200, -0.06));
  group.add(dome(f, 3600, 1450, 260, 170, 0.0));
  // Lights of the coast towns and the far city at the foot of the hills.
  const lights = cityLights(f, [
    { d: 5000, x0: -2600, x1: 300, y: 40, n: 1100, depth: 300 },
    { d: 2900, x0: 700, x1: 1700, y: 10, n: 500, depth: 200 },
    { d: 7600, x0: -3600, x1: 3200, y: 200, n: 900, depth: 300 },
  ]);
  group.add(lights.object);
  // Dunes and lagoons in the middle distance, left, below the hills.
  group.add(dunes(f, 1100, 2000, -1300, -250, 2));
  // Coconut palms along the shore and between the dunes.
  for (let i = 0; i < 26; i++) {
    const r = (j: number): number => {
      const s = Math.sin(i * 51.7 + j * 9.1) * 43758.5453;
      return s - Math.floor(s);
    };
    const p = palm(18 + r(1) * 12, 0.15 + r(2) * 0.35, r(3) * 6);
    p.position.copy(at(f, 900 + r(4) * 1100, -1200 + r(5) * 1500, 1));
    p.rotation.y = r(6) * 6.28;
    group.add(p);
  }
  return {
    group,
    update(t: number) {
      lights.update(t);
    },
  };
}

/** The ipê, near the lens on the left, so its bloom frames the shot (and falls out of focus). */
export function createIpe(f: Frame, groundAt: (x: number, z: number) => number): THREE.Group {
  const tree = ipe(8.5);
  const p = at(f, 19, -6.2, 0);
  p.y = groundAt(p.x, p.z) - 0.1;
  tree.position.copy(p);
  tree.rotation.y = 0.7;
  tree.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = true;
  });
  return tree;
}
