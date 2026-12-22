/**
 * The church being built and then finished, over the skeleton of stages/structures.ts: what a
 * site in Brazil would show once the frame is cast and stripped (ceramic block walls rising
 * course by course between the columns, tube scaffolding outside, roofing going on from the back,
 * the plywood of the ground beams stacked on the rock, block pallets inside), and then the finish
 * (white render on the walls, black frames above the ring beam and in the gables, a polished
 * concrete floor over the foundations, a warm wooden ceiling under the roof, pews either side of
 * a wide aisle, the two steps of the chancel, warm uplights on the ring beams). No lights are
 * added to the scene: the warm light is drawn by the materials themselves, so nothing compiles in
 * flight and the sky stays one.
 *
 * Owner: Opus.
 */
import * as THREE from 'three';
import {
  AXES_X,
  CHANCEL,
  FRAMES,
  GROUND,
  HALF,
  KNEE,
  PITCH,
  RING,
  ROCK,
  Z1,
  Z6,
  Z7,
  rafterY,
} from './church-plan';

/** How far each part has come, 0 to 1, from structures.ts (all from the scroll: it rewinds). */
export interface BuildState {
  /** Walls rising course by course (ceramic block). */
  walls: number;
  /** Scaffolding in place. */
  scaffold: number;
  /** Roofing, bay by bay from the back. */
  roof: number;
  /** Stripped forms and block pallets on the site. */
  site: number;
  /** The finish: render, floor, frames, ceiling. */
  finish: number;
  /** Pews and the chancel steps. */
  furnish: number;
  /** The warm light of the finished church. */
  warm: number;
  time: number;
  fog: number;
  fogColor: THREE.Color;
}

const COMMON = /* glsl */ `
uniform float uShow, uWarm, uFogDensity;
uniform vec3 uFogColor;
float churchHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// Dissolve without sorting: a stable screen dither, so parts arrive and leave with no pop.
void churchDither(float show) {
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (n > show) discard;
}
// The light inside, drawn rather than lit: the night sky from above, cold, and once it is finished
// the warm uplights on the ring beams and at the column feet.
vec3 churchLight(vec3 base, vec3 n, vec3 w) {
  float sky = 0.3 + 0.32 * max(n.y, 0.0) + 0.12 * max(dot(n, normalize(vec3(-0.5, 0.35, 0.8))), 0.0);
  // Once it is finished the cold of the sky gives way, inside, to the warm uplight.
  vec3 col = base * sky * vec3(0.82, 0.9, 1.05) * (1.0 - 0.45 * uWarm);
  float up = exp(-abs(w.y - ${RING.toFixed(2)}) * 0.45) * 1.1 + exp(-max(w.y - ${GROUND.toFixed(2)}, 0.0) * 1.2) * 0.45;
  col += base * vec3(1.0, 0.52, 0.22) * up * uWarm * 1.15;
  return col;
}
vec3 churchFog(vec3 col, vec3 w) {
  float d = length(cameraPosition - w) * uFogDensity;
  return mix(col, uFogColor, 1.0 - exp(-d * d));
}
`;

const FINISH_VERTEX = /* glsl */ `
varying vec3 vColor;
varying vec3 vN;
varying vec3 vW;
void main() {
  vColor = vec3(1.0);
  #ifdef USE_INSTANCING_COLOR
    vColor = instanceColor;
  #endif
  mat4 m = modelMatrix * instanceMatrix;
  vN = normalize(mat3(m) * normal);
  vec4 w = m * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FINISH_FRAGMENT = /* glsl */ `
${COMMON}
varying vec3 vColor;
varying vec3 vN;
varying vec3 vW;
void main() {
  churchDither(uShow);
  // A colour above 1 is a light source (the uplight strips): drawn as it is.
  if (vColor.r > 1.0) {
    gl_FragColor = vec4(vColor * (0.15 + 0.85 * uWarm), 1.0);
    return;
  }
  gl_FragColor = vec4(churchFog(churchLight(vColor, normalize(vN), vW), vW), 1.0);
}`;

/** Walls: ceramic block, course by course, then white render. */
const WALL_VERTEX = /* glsl */ `
attribute vec3 aWall;
varying vec3 vN;
varying vec3 vW;
varying vec2 vAt;
varying vec3 vWall;
void main() {
  mat4 m = modelMatrix * instanceMatrix;
  vN = normalize(mat3(m) * normal);
  vec4 w = m * vec4(position, 1.0);
  vW = w.xyz;
  // Metres along the wall and up from its foot.
  vAt = vec2((position.x + 0.5) * aWall.x, (position.y + 0.5) * aWall.y);
  vWall = aWall;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const WALL_FRAGMENT = /* glsl */ `
${COMMON}
uniform float uRise, uRender;
varying vec3 vN;
varying vec3 vW;
varying vec2 vAt;
varying vec3 vWall;
void main() {
  churchDither(uShow);
  // Built height: each wall a little behind or ahead of the others (aWall.z), whole courses of
  // 20 cm, and the last metre and a half toothed down at one end, as a bricklayer leaves it.
  float h = clamp(uRise * 1.35 - vWall.z * 0.35, 0.0, 1.0) * vWall.y;
  float tooth = max(0.0, vAt.x - (vWall.x - 1.6)) * 0.5 * (1.0 - smoothstep(0.8, 0.95, uRise));
  float top = floor((h - tooth) / 0.2) * 0.2;
  if (uRender < 0.5 && vAt.y > top) discard;
  float row = floor(vAt.y / 0.2);
  float along = vAt.x + mod(row, 2.0) * 0.2;
  float col = floor(along / 0.4);
  vec2 f = vec2(fract(along / 0.4) * 0.4, fract(vAt.y / 0.2) * 0.2);
  float mortar = step(f.x, 0.012) + step(f.y, 0.012);
  vec3 block = vec3(0.6, 0.27, 0.15) * (0.85 + 0.3 * churchHash(vec2(row, col)));
  block = mix(block, vec3(0.55, 0.53, 0.5), clamp(mortar, 0.0, 1.0) * 0.8);
  // The render: warm white, a faint trowel texture.
  vec3 render = vec3(0.86, 0.84, 0.8) * (0.97 + 0.03 * churchHash(floor(vW.xz * 9.0) + floor(vW.y * 9.0)));
  vec3 base = mix(block, render, uRender);
  gl_FragColor = vec4(churchFog(churchLight(base, normalize(vN), vW), vW), 1.0);
}`;

/** Roofing: graphite sandwich panels above; below, bare then a warm wooden ceiling. */
const ROOF_VERTEX = /* glsl */ `
attribute float aBay;
varying vec3 vN;
varying vec3 vW;
varying vec3 vLocal;
varying float vBay;
void main() {
  mat4 m = modelMatrix * instanceMatrix;
  vN = normalize(mat3(m) * normal);
  vLocal = position;
  vBay = aBay;
  vec4 w = m * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const ROOF_FRAGMENT = /* glsl */ `
${COMMON}
uniform float uRoof, uRender;
varying vec3 vN;
varying vec3 vW;
varying vec3 vLocal;
varying float vBay;
void main() {
  churchDither(uShow);
  // Panels go on bay by bay from the back, each from its back end forward.
  float fill = clamp(uRoof * 6.0 - vBay, 0.0, 1.0);
  if (vLocal.z + 0.5 > fill) discard;
  vec3 n = normalize(vN);
  vec3 base;
  if (n.y > 0.2) {
    base = vec3(0.09, 0.1, 0.11);
  } else {
    // Underside: the panel's white face while it is a site, then cedar boards along the slope.
    float board = fract(vW.z / 0.15);
    vec3 cedar = vec3(0.5, 0.27, 0.13) * (0.82 + 0.25 * churchHash(vec2(floor(vW.z / 0.15), 3.0)));
    cedar *= 0.88 + 0.12 * smoothstep(0.0, 0.08, board);
    base = mix(vec3(0.72, 0.73, 0.74), cedar, uRender);
  }
  vec3 col = churchLight(base, n, vW);
  // The ceiling catches the uplight most near the eaves.
  float eaves = smoothstep(${(KNEE + 1.6).toFixed(2)}, ${KNEE.toFixed(2)}, vW.y);
  col += base * vec3(1.0, 0.6, 0.3) * eaves * uWarm * uRender * 1.4 * step(n.y, 0.2);
  gl_FragColor = vec4(churchFog(col, vW), 1.0);
}`;

/** The floor over the foundations: polished concrete, a joint over every ground beam. */
const FLOOR_FRAGMENT = /* glsl */ `
${COMMON}
varying vec3 vColor;
varying vec3 vN;
varying vec3 vW;
void main() {
  churchDither(uShow);
  vec3 base = vec3(0.3, 0.31, 0.32) * (0.94 + 0.12 * churchHash(floor(vW.xz * 1.7)));
  // Axes 1 to 6 every 6 m, and the nave's centre line.
  float dz = abs(mod(vW.z - ${Z1.toFixed(2)} + 3.0, 6.0) - 3.0);
  float joint = (1.0 - smoothstep(0.0, 0.03, dz)) * step(vW.z, ${(Z1 + 0.1).toFixed(2)}) * step(${(Z6 - 0.1).toFixed(2)}, vW.z);
  joint = max(joint, 1.0 - smoothstep(0.0, 0.03, abs(vW.x)));
  base *= 1.0 - 0.45 * joint;
  vec3 col = churchLight(base, normalize(vN), vW);
  // A satin sheen down the aisle, where the warm light falls along it.
  col += vec3(1.0, 0.66, 0.38) * uWarm * 0.06 * (1.0 - smoothstep(0.0, 3.0, abs(vW.x)));
  gl_FragColor = vec4(churchFog(col, vW), 1.0);
}`;

const uniformsFor = <T extends Record<string, { value: number }>>(extra: T = {} as T) => ({
  uShow: { value: 0 },
  uWarm: { value: 0 },
  uFogDensity: { value: 0 },
  uFogColor: { value: new THREE.Color() },
  ...extra,
});

type Box = {
  at: [number, number, number];
  size: [number, number, number];
  turn?: number;
  color?: THREE.ColorRepresentation;
};

function instanced(
  geo: THREE.BufferGeometry,
  material: THREE.Material,
  boxes: Box[],
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, material, Math.max(1, boxes.length));
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const zAxis = new THREE.Vector3(0, 0, 1);
  const c = new THREE.Color();
  boxes.forEach((b, i) => {
    q.setFromAxisAngle(zAxis, b.turn ?? 0);
    m.compose(new THREE.Vector3(...b.at), q, new THREE.Vector3(...b.size));
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, c.set(b.color ?? 0xffffff));
  });
  mesh.count = boxes.length;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}

export function createBuild(): { group: THREE.Group; update(s: BuildState): void } {
  const group = new THREE.Group();
  group.name = 'church-build';
  const box = new THREE.BoxGeometry(1, 1, 1);
  const { A, B, C, D, E, F } = AXES_X;
  const finish = (): THREE.ShaderMaterial =>
    new THREE.ShaderMaterial({
      vertexShader: FINISH_VERTEX,
      fragmentShader: FINISH_FRAGMENT,
      uniforms: uniformsFor(),
    });

  // Walls between the columns: along rows A and F up to the ring beams, the facade either side
  // of the door, the nave's back either side of the chancel, the chancel's sides.
  const walls: {
    at: [number, number, number];
    len: number;
    h: number;
    alongX: boolean;
    lag: number;
  }[] = [];
  const wallTop = RING - 0.4;
  FRAMES.slice(0, -1).forEach((z, i) => {
    const z2 = FRAMES[i + 1] ?? z - 6;
    const len = Math.abs(z2 - z) - 0.25;
    for (const x of [A, F]) {
      walls.push({
        at: [x, GROUND, (z + z2) / 2],
        len,
        h: wallTop - GROUND,
        alongX: false,
        lag: (i * 0.17 + (x > 0 ? 0.4 : 0)) % 1,
      });
    }
  });
  // The facade either side of the door, up to its ring beam (the lintel).
  for (const [x0, x1] of [
    [A + 0.3, C - 0.1],
    [D + 0.1, F - 0.3],
  ] as const) {
    walls.push({
      at: [(x0 + x1) / 2, GROUND, Z1],
      len: x1 - x0,
      h: RING - 0.25 - GROUND,
      alongX: true,
      lag: 0.55,
    });
  }
  // The nave's back, A to B and E to F, up to the ring level; the chancel sides up to its beams.
  for (const [x0, x1] of [
    [A + 0.3, B - 0.125],
    [E + 0.125, F - 0.3],
  ] as const) {
    walls.push({
      at: [(x0 + x1) / 2, GROUND, Z6],
      len: x1 - x0,
      h: wallTop - GROUND,
      alongX: true,
      lag: 0.2,
    });
  }
  for (const x of [B, E]) {
    walls.push({
      at: [x, GROUND, (Z6 + Z7) / 2],
      len: Math.abs(Z7 - Z6) - 0.25,
      h: CHANCEL - 0.5 - GROUND,
      alongX: false,
      lag: 0.1,
    });
  }
  const wallGeo = box.clone();
  const wallAttr = new Float32Array(walls.length * 3);
  walls.forEach((w, i) => wallAttr.set([w.len, w.h, w.lag], i * 3));
  wallGeo.setAttribute('aWall', new THREE.InstancedBufferAttribute(wallAttr, 3));
  const wallUniforms = uniformsFor({ uRise: { value: 0 }, uRender: { value: 0 } });
  const wallMesh = instanced(
    wallGeo,
    new THREE.ShaderMaterial({
      vertexShader: WALL_VERTEX,
      fragmentShader: WALL_FRAGMENT,
      uniforms: wallUniforms,
    }),
    walls.map((w) => ({
      at: [w.at[0], w.at[1] + w.h / 2, w.at[2]],
      // Local X runs along the wall: a wall along the nave is turned a quarter about Y below.
      size: [w.len, w.h, 0.14],
    })),
  );
  // Turn the walls that run along the nave.
  {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
    walls.forEach((w, i) => {
      if (w.alongX) return;
      m.compose(
        new THREE.Vector3(w.at[0], w.at[1] + w.h / 2, w.at[2]),
        q,
        new THREE.Vector3(w.len, w.h, 0.14),
      );
      wallMesh.setMatrixAt(i, m);
    });
    wallMesh.instanceMatrix.needsUpdate = true;
  }
  group.add(wallMesh);

  // Roofing: one panel per bay and per slope, on the purlins.
  const slope = Math.atan(PITCH);
  const roofBoxes: Box[] = [];
  const bays: number[] = [];
  const run = HALF / Math.cos(slope) + 0.6;
  FRAMES.slice(0, -1).forEach((z, i) => {
    const z2 = FRAMES[i + 1] ?? z - 6;
    for (const side of [-1, 1]) {
      const xMid = (side * HALF) / 2 + side * 0.25;
      const y = rafterY(xMid) + 0.3 / Math.cos(slope) + 0.34;
      roofBoxes.push({
        at: [xMid, y, (z + z2) / 2],
        size: [run, 0.06, Math.abs(z2 - z)],
        turn: -side * slope,
      });
      // Bays counted from the back: the panels go on from the chancel forward.
      bays.push(FRAMES.length - 2 - i);
    }
  });
  const roofGeo = box.clone();
  roofGeo.setAttribute('aBay', new THREE.InstancedBufferAttribute(new Float32Array(bays), 1));
  const roofUniforms = uniformsFor({ uRoof: { value: 0 }, uRender: { value: 0 } });
  group.add(
    instanced(
      roofGeo,
      new THREE.ShaderMaterial({
        vertexShader: ROOF_VERTEX,
        fragmentShader: ROOF_FRAGMENT,
        uniforms: roofUniforms,
      }),
      roofBoxes,
    ),
  );

  // The floor at 0.00: nave and chancel, over the ground beams.
  const floorUniforms = uniformsFor();
  const floorMesh = instanced(
    box.clone(),
    new THREE.ShaderMaterial({
      vertexShader: FINISH_VERTEX,
      fragmentShader: FLOOR_FRAGMENT,
      uniforms: floorUniforms,
    }),
    [
      {
        at: [0, GROUND - 0.02, (Z1 + Z6) / 2],
        size: [HALF * 2 + 0.3, 0.06, Math.abs(Z6 - Z1) + 0.2],
      },
      {
        at: [0, GROUND - 0.02, (Z6 + Z7) / 2],
        size: [Math.abs(E - B) + 0.25, 0.06, Math.abs(Z7 - Z6)],
      },
    ],
  );
  group.add(floorMesh);

  // Scaffolding outside rows A and F: standards every 2 m on two lines, ledgers at every lift,
  // transoms every 4 m, a plank deck at the ring level.
  const steel = 0x7d848b;
  const sc: Box[] = [];
  const zs: number[] = [];
  for (let z = Z1; z >= Z6 - 0.01; z -= 2) zs.push(z);
  for (const side of [-1, 1]) {
    const lines = [side * (HALF + 0.7), side * (HALF + 1.7)];
    for (const x of lines)
      for (const z of zs)
        sc.push({ at: [x, (ROCK + 8.6) / 2, z], size: [0.05, 8.6 - ROCK, 0.05], color: steel });
    for (const y of [2.2, 4.2, 6.2, 8.2]) {
      for (const x of lines)
        sc.push({ at: [x, y, (Z1 + Z6) / 2], size: [0.05, 0.05, Math.abs(Z6 - Z1)], color: steel });
      zs.forEach((z, i) => {
        if (i % 2 === 0)
          sc.push({ at: [side * (HALF + 1.2), y, z], size: [1.1, 0.05, 0.05], color: steel });
      });
    }
    sc.push({
      at: [side * (HALF + 1.2), RING + 0.33, (Z1 + Z6) / 2],
      size: [0.9, 0.04, Math.abs(Z6 - Z1)],
      color: 0x6a5238,
    });
  }
  const scaffoldMat = finish();
  group.add(instanced(box, scaffoldMat, sc));

  // The site: the ground beams' plywood, stripped and stacked flat on the rock with their steel
  // ties beside them, and pallets of ceramic block waiting by the walls.
  const site: Box[] = [];
  for (let i = 0; i < 6; i++) {
    site.push({
      at: [-4.2, ROCK + 0.03 + i * 0.022, -60.2],
      size: [2.44, 0.02, 1.22],
      color: i % 2 ? 0x3b2a1f : 0x33251b,
    });
  }
  for (let i = 0; i < 4; i++)
    site.push({
      at: [-4.2 + 1.6, ROCK + 0.04, -59.6 + i * 0.18],
      size: [0.9, 0.04, 0.04],
      color: 0x2a2d31,
    });
  for (const [x, z] of [
    [-5.6, -66.5],
    [5.4, -71.5],
    [-5.4, -77.2],
  ] as const) {
    site.push({ at: [x, ROCK + 0.07, z], size: [1.1, 0.14, 1.1], color: 0x6b5035 });
    site.push({ at: [x, ROCK + 0.52, z], size: [1.0, 0.76, 1.0], color: 0x9a4a28 });
  }
  const siteMat = finish();
  group.add(instanced(box, siteMat, site));

  // Black aluminium frames: above the ring beams between the columns, and across the gables.
  const black = 0x0d0f12;
  const frames: Box[] = [];
  const sill = RING + 0.2;
  const head = KNEE - 0.5;
  FRAMES.slice(0, -1).forEach((z, i) => {
    const z2 = FRAMES[i + 1] ?? z - 6;
    for (const x of [A, F]) {
      for (let j = 0; j <= 4; j++) {
        const zz = z - 0.125 - (j / 4) * (Math.abs(z2 - z) - 0.25);
        frames.push({
          at: [x, (sill + head) / 2, zz],
          size: [0.06, head - sill, 0.06],
          color: black,
        });
      }
      for (const y of [sill, (sill + head) / 2, head])
        frames.push({
          at: [x, y, (z + z2) / 2],
          size: [0.06, 0.06, Math.abs(z2 - z) - 0.25],
          color: black,
        });
    }
  });
  const gable = (z: number, from: number): void => {
    for (let x = -HALF + 1; x <= HALF - 1 + 1e-6; x += 1) {
      const top = rafterY(x) - 0.3;
      if (top <= from) continue;
      frames.push({ at: [x, (from + top) / 2, z], size: [0.06, top - from, 0.06], color: black });
    }
    for (const y of [from, from + 2.4, from + 4.8]) {
      const reach = HALF - (y + 0.3 - KNEE) / PITCH;
      const half = Math.min(HALF - 0.3, reach);
      if (half > 0.5) frames.push({ at: [0, y, z], size: [half * 2, 0.06, 0.06], color: black });
    }
  };
  gable(Z1, RING + 0.25);
  gable(Z6, CHANCEL + 0.05);
  // Warm uplight strips on the ring beams and at the foot of every portal column.
  const strips: Box[] = [];
  const lamp = new THREE.Color(2.6, 1.45, 0.62);
  for (const x of [A, F])
    strips.push({
      at: [x - Math.sign(x) * 0.12, RING + 0.03, (Z1 + Z6) / 2],
      size: [0.05, 0.03, Math.abs(Z6 - Z1)],
      color: lamp,
    });
  for (const z of FRAMES)
    for (const x of [A, F])
      strips.push({
        at: [x - Math.sign(x) * 0.34, GROUND + 0.04, z],
        size: [0.06, 0.05, 0.3],
        color: lamp,
      });
  const framesMat = finish();
  group.add(instanced(box, framesMat, [...frames, ...strips]));

  // Pews either side of a 3.2 m aisle, and the chancel's two steps.
  const wood = 0x5a321a;
  const pews: Box[] = [];
  for (let i = 0; i < 18; i++) {
    const z = Z1 - 4 - i * 1.0;
    for (const side of [-1, 1]) {
      const xc = side * 3.7;
      pews.push({ at: [xc, GROUND + 0.45, z], size: [4.2, 0.06, 0.42], color: wood });
      pews.push({ at: [xc, GROUND + 0.78, z + 0.22], size: [4.2, 0.42, 0.05], color: wood });
      for (const e of [-1, 1])
        pews.push({
          at: [xc + e * 2.08, GROUND + 0.43, z + 0.05],
          size: [0.05, 0.86, 0.5],
          color: 0x1b1c1f,
        });
    }
  }
  pews.push({
    at: [0, GROUND + 0.085, (Z6 + Z7) / 2],
    size: [Math.abs(E - B) - 0.25, 0.17, Math.abs(Z7 - Z6)],
    color: 0x6f6b66,
  });
  pews.push({
    at: [0, GROUND + 0.255, (Z6 + Z7) / 2 - 0.75],
    size: [Math.abs(E - B) - 0.25, 0.17, Math.abs(Z7 - Z6) - 1.5],
    color: 0x77736d,
  });
  const pewsMat = finish();
  group.add(instanced(box, pewsMat, pews));

  const all = [
    wallUniforms,
    roofUniforms,
    floorUniforms,
    scaffoldMat.uniforms,
    siteMat.uniforms,
    framesMat.uniforms,
    pewsMat.uniforms,
  ];
  return {
    group,
    update(s) {
      for (const u of all) {
        (u['uWarm'] as { value: number }).value = s.warm;
        (u['uFogDensity'] as { value: number }).value = s.fog;
        (u['uFogColor'] as { value: THREE.Color }).value.copy(s.fogColor);
      }
      wallUniforms.uShow.value = s.walls > 0.001 ? 1 : 0;
      wallUniforms.uRise.value = s.walls;
      wallUniforms.uRender.value = s.finish;
      roofUniforms.uShow.value = s.roof > 0.001 ? 1 : 0;
      roofUniforms.uRoof.value = s.roof;
      roofUniforms.uRender.value = s.finish;
      floorUniforms.uShow.value = s.finish;
      (scaffoldMat.uniforms['uShow'] as { value: number }).value = s.scaffold;
      (siteMat.uniforms['uShow'] as { value: number }).value = s.site;
      (framesMat.uniforms['uShow'] as { value: number }).value = s.finish;
      (pewsMat.uniforms['uShow'] as { value: number }).value = s.furnish;
      group.visible = s.walls > 0.001 || s.scaffold > 0.001 || s.roof > 0.001 || s.site > 0.001;
      group.children.forEach((c) => {
        const mat = (c as THREE.Mesh).material as THREE.ShaderMaterial;
        c.visible = (mat.uniforms['uShow'] as { value: number }).value > 0.001;
      });
    },
  };
}
