/**
 * The base place behind the traveller: the falls of Iguaçu, made bigger than life. Past the pad
 * the plateau breaks into a horseshoe gorge: basalt walls in two tiers, dozens of falls pouring
 * over the rim onto a ledge and again into the river, mist boiling up from the throat, jungle
 * along every rim. Beyond, the land climbs in steps to hazy giants, so the scale keeps growing
 * as the eye rises. Composed for the frame, painted more than photographed.
 */
import * as THREE from 'three';
import { fbm } from '../earth/terrain';
import type { Frame } from './backdrop';

export const RIVER_Y = -190;
// Taller than the real falls (about 80 m): the gorge has to read from the plateau.
const RIM_Y = 150;
const LEDGE_Y = 10;

const at = (f: Frame, d: number, x: number, y: number): THREE.Vector3 =>
  f.eye.clone().setY(0).addScaledVector(f.forward, d).addScaledVector(f.right, x).setY(y);

const NOISE = `
float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 x) { vec2 i = floor(x); vec2 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
float fb(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n2(p); p *= 2.1; a *= 0.5; } return s; }
`;

const WALL_VERTEX = `
varying vec3 vWorld; varying vec3 vN; varying vec2 vUv;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

/** Basalt: dark columns, moss on every ledge, warm light on the faces turned to the glow. */
const WALL_FRAGMENT = `
uniform vec3 uGlow, uHaze, uEye; uniform float uHazeDensity;
varying vec3 vWorld; varying vec3 vN; varying vec2 vUv;
${NOISE}
void main() {
  vec3 n = normalize(vN);
  float cols = n2(vec2(vUv.x * 900.0, vWorld.y * 0.01)) * 0.6 + n2(vec2(vUv.x * 3000.0, vWorld.y * 0.05)) * 0.4;
  vec3 rock = mix(vec3(0.12, 0.1, 0.09), vec3(0.3, 0.25, 0.21), cols);
  // Moss and ferns: green in bands where water seeps and on the ledges.
  float moss = smoothstep(0.45, 0.75, fb(vec2(vUv.x * 120.0, vWorld.y * 0.03)));
  moss = max(moss, smoothstep(0.88, 1.0, vUv.y) * 0.9);
  rock = mix(rock, vec3(0.1, 0.22, 0.08), moss * 0.85);
  float glow = max(dot(n, normalize(uGlow)), 0.0);
  vec3 col = rock * (vec3(0.3, 0.33, 0.45) + vec3(1.5, 0.95, 0.75) * glow);
  float dist = length(vWorld - uEye);
  col = mix(col, uHaze, 1.0 - exp(-pow(dist * uHazeDensity, 1.5)));
  // Mist at the foot of each tier.
  col = mix(col, uHaze * 1.4, smoothstep(0.35, 0.0, vUv.y) * 0.55);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

/** Falling water: bright streaks racing down, ragged edges, a pale veil where it breaks. */
const FALL_FRAGMENT = `
uniform float uTime, uSeed; uniform vec3 uHaze, uEye; uniform float uHazeDensity;
varying vec3 vWorld; varying vec3 vN; varying vec2 vUv;
${NOISE}
void main() {
  float x = vUv.x; float y = vUv.y;
  float streaks = n2(vec2(x * 60.0, y * 3.0 + uTime * 1.8)) * 0.55 + n2(vec2(x * 160.0, y * 8.0 + uTime * 3.2)) * 0.45;
  float edge = smoothstep(0.0, 0.12, x) * smoothstep(1.0, 0.88, x);
  // The curtain splits into strands with dark rock showing between them.
  float strands = smoothstep(0.38, 0.62, fb(vec2(x * 7.0 + uSeed, y * 0.4)));
  float rag = smoothstep(0.3, 0.65, fb(vec2(x * 14.0, y * 2.5 + uTime * 0.7)));
  float a = clamp(strands * (0.35 + 0.65 * rag) * (0.5 + 0.7 * streaks), 0.0, 1.0) * edge;
  vec3 col = mix(vec3(0.62, 0.7, 0.78), vec3(1.0, 0.98, 0.95), streaks);
  // The bottom dissolves into spray.
  a *= mix(0.55, 1.0, smoothstep(0.0, 0.25, y));
  float dist = length(vWorld - uEye);
  col = mix(col, uHaze * 1.5, 1.0 - exp(-pow(dist * uHazeDensity, 1.5)) * 0.8);
  gl_FragColor = vec4(col * 1.25, a);
  #include <colorspace_fragment>
}`;

function wallMaterial(f: Frame): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: WALL_VERTEX,
    fragmentShader: WALL_FRAGMENT,
    uniforms: {
      uGlow: { value: f.glow },
      uHaze: { value: f.haze },
      uEye: { value: f.eye },
      uHazeDensity: { value: 0.00016 },
    },
    side: THREE.DoubleSide,
  });
}

interface Arc {
  centre: THREE.Vector3;
  radius: number;
  a0: number;
  a1: number;
}

/** A point on a horseshoe arc. Angle 0 points straight away from the camera. */
function arcPoint(f: Frame, arc: Arc, a: number, r: number, y: number): THREE.Vector3 {
  return arc.centre
    .clone()
    .addScaledVector(f.forward, Math.cos(a) * r)
    .addScaledVector(f.right, Math.sin(a) * r)
    .setY(y);
}

/** One tier of wall along the arc, from `top` down to `bottom`, with a ragged rim. */
function wall(f: Frame, arc: Arc, top: number, bottom: number, seed: number): THREE.Mesh {
  const steps = 260;
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = arc.a0 + (arc.a1 - arc.a0) * t;
    const wob = (fbm(t * 9 + seed, seed, 4) - 0.5) * 50;
    const rimY = top + (fbm(t * 14 + seed * 3, 2, 3) - 0.5) * 22;
    const p0 = arcPoint(f, arc, a, arc.radius + wob, rimY);
    const p1 = arcPoint(f, arc, a, arc.radius + wob + 8, bottom);
    pos.push(p1.x, p1.y, p1.z, p0.x, p0.y, p0.z);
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
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, wallMaterial(f));
}

/** A shelf of land behind a rim (top of the tier), so the walls read as the edge of something. */
function shelf(f: Frame, arc: Arc, y: number, depth: number): THREE.Mesh {
  const steps = 120;
  const pos: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = arc.a0 + ((arc.a1 - arc.a0) * i) / steps;
    const p0 = arcPoint(f, arc, a, arc.radius - 5, y);
    const p1 = arcPoint(f, arc, a, arc.radius + depth, y);
    pos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
    if (i < steps) {
      const k = i * 2;
      index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ color: 0x0f2210, roughness: 1, side: THREE.DoubleSide }),
  );
}

/** A waterfall ribbon in front of the wall at angle `a`, `width` metres wide. */
function fall(
  f: Frame,
  arc: Arc,
  a: number,
  width: number,
  top: number,
  bottom: number,
  mat: THREE.ShaderMaterial,
): THREE.Mesh {
  const ang = width / arc.radius;
  const seg = 8;
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const aa = a - ang / 2 + (ang * i) / seg;
    for (const [y, r, v] of [
      [bottom, arc.radius - 18, 0],
      [top + 2, arc.radius - 4, 1],
    ] as const) {
      const p = arcPoint(f, arc, aa, r, y);
      pos.push(p.x, p.y, p.z);
      uv.push(i / seg, v);
    }
    if (i < seg) {
      const k = i * 2;
      index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const own = mat.clone();
  own.uniforms['uTime'] = mat.uniforms['uTime'] ?? { value: 0 };
  own.uniforms['uSeed'] = { value: a * 37.0 };
  const mesh = new THREE.Mesh(geo, own);
  mesh.renderOrder = 2;
  return mesh;
}

/** Mist: soft puffs rising from the foot of the falls, a tall plume from the throat. */
function mist(points: THREE.Vector3[], plume: THREE.Vector3) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,0.8)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.3)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const map = new THREE.CanvasTexture(canvas);
  const group = new THREE.Group();
  const puffs: { s: THREE.Sprite; from: THREE.Vector3; seed: number; big: boolean }[] = [];
  const add = (from: THREE.Vector3, n: number, big: boolean): void => {
    for (let i = 0; i < n; i++) {
      const mat = new THREE.SpriteMaterial({
        map,
        color: 0xd8e2f0,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        fog: false,
      });
      const s = new THREE.Sprite(mat);
      group.add(s);
      puffs.push({ s, from, seed: Math.random(), big });
    }
  };
  for (const p of points) add(p, 6, false);
  add(plume, 40, true);
  return {
    object: group,
    update(t: number) {
      for (const { s, from, seed, big } of puffs) {
        const life = (t * (big ? 0.025 : 0.05) + seed) % 1;
        const rise = big ? 420 : 110;
        s.position.set(
          from.x + (seed - 0.5) * (big ? 260 : 60) + life * 40,
          from.y + life * rise,
          from.z + (seed - 0.5) * 60,
        );
        const size = (big ? 120 : 50) + life * (big ? 380 : 120);
        s.scale.set(size, size, 1);
        s.material.opacity = Math.sin(life * Math.PI) * (big ? 0.2 : 0.16);
      }
    },
  };
}

export function createIguacu(f: Frame) {
  const group = new THREE.Group();
  const time = { value: 0 };
  const fallMat = new THREE.ShaderMaterial({
    vertexShader: WALL_VERTEX,
    fragmentShader: FALL_FRAGMENT,
    uniforms: {
      uTime: time,
      uSeed: { value: 0 },
      uHaze: { value: f.haze },
      uEye: { value: f.eye },
      uHazeDensity: { value: 0.00016 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // The horseshoe: opening towards us, its throat a little right of centre, behind the pad.
  const upper: Arc = { centre: at(f, 1500, 120, 0), radius: 560, a0: -1.95, a1: 1.95 };
  const lower: Arc = { ...upper, radius: upper.radius - 70 };
  group.add(wall(f, upper, RIM_Y, LEDGE_Y, 1.7));
  group.add(wall(f, lower, LEDGE_Y, RIVER_Y - 10, 4.2));
  group.add(shelf(f, upper, RIM_Y - 2, 900));
  group.add(shelf(f, lower, LEDGE_Y, 64));

  // Falls: many along the upper rim, fewer but wider below; densest in the throat.
  const foot: THREE.Vector3[] = [];
  for (let i = 0; i < 34; i++) {
    const s = Math.sin(i * 12.9898) * 43758.5453;
    const r = s - Math.floor(s);
    const a = -1.7 + (3.4 * i) / 33 + (r - 0.5) * 0.06;
    const throat = Math.exp(-a * a * 3);
    const w = 18 + r * 30 + throat * 70;
    if (r < 0.25 && throat < 0.3) continue;
    group.add(fall(f, upper, a, w, RIM_Y, LEDGE_Y, fallMat));
    if (throat > 0.25 || r > 0.6) {
      group.add(fall(f, lower, a, w * 1.4, LEDGE_Y, RIVER_Y, fallMat));
      foot.push(arcPoint(f, lower, a, lower.radius - 40, RIVER_Y + 5));
    }
  }

  // The river: dark, moving water at the bottom of the gorge.
  const river = new THREE.Mesh(
    new THREE.CircleGeometry(lower.radius + 40, 64),
    new THREE.MeshStandardMaterial({ color: 0x1c2b2a, roughness: 0.25, metalness: 0.1 }),
  );
  river.rotation.x = -Math.PI / 2;
  river.position.copy(upper.centre).setY(RIVER_Y);
  group.add(river);

  // Jungle along the rims: dense dark crowns, instanced.
  const crowns = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }),
    2600,
  );
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  let n = 0;
  for (const [arc, y, count] of [
    [upper, RIM_Y, 2000],
    [lower, LEDGE_Y, 600],
  ] as const) {
    for (let i = 0; i < count; i++) {
      const s = Math.sin((i + y) * 78.233) * 43758.5453;
      const r = s - Math.floor(s);
      const s2 = Math.sin((i + y) * 39.425) * 12543.21;
      const r2 = s2 - Math.floor(s2);
      const a = arc.a0 + (arc.a1 - arc.a0) * r;
      const p = arcPoint(f, arc, a, arc.radius + 10 + r2 * (arc === upper ? 260 : 40), y);
      const size = 9 + r2 * 16;
      m.compose(
        p.setY(y + size * 0.4),
        new THREE.Quaternion(),
        new THREE.Vector3(size, size * 0.8, size),
      );
      crowns.setMatrixAt(n, m);
      c.setHSL(0.27 + r * 0.06, 0.45, 0.07 + r2 * 0.06);
      crowns.setColorAt(n, c);
      n++;
    }
  }
  crowns.count = n;
  group.add(crowns);

  // The plume from the throat and the spray at the foot of each fall.
  const spray = mist(foot, arcPoint(f, lower, 0, lower.radius - 60, RIVER_Y));
  group.add(spray.object);

  return {
    group,
    update(t: number) {
      time.value = t;
      spray.update(t);
    },
  };
}
