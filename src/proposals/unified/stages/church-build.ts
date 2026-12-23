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
float churchNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(churchHash(i), churchHash(i + vec2(1.0, 0.0)), f.x),
             mix(churchHash(i + vec2(0.0, 1.0)), churchHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// Dissolve without sorting: a stable screen dither, so parts arrive and leave with no pop.
void churchDither(float show) {
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (n > show) discard;
}
// The light inside, drawn rather than lit: the blue hour from above and through the open sides,
// cool on what faces up and darker under; once it is finished, the warm light grazing up the walls
// from the strips on the ring beams, and a pool at the foot of every column along both rows.
vec3 churchLight(vec3 base, vec3 n, vec3 w) {
  float sky = 0.26 + 0.36 * max(n.y, 0.0) + 0.12 * max(dot(n, normalize(vec3(-0.5, 0.35, 0.8))), 0.0)
    - 0.1 * max(-n.y, 0.0);
  vec3 col = base * sky * vec3(0.6, 0.76, 1.12) * (1.0 - 0.7 * uWarm);
  float side = smoothstep(4.5, 6.8, abs(w.x));
  float dz = abs(mod(w.z - ${Z1.toFixed(2)} + 3.0, 6.0) - 3.0);
  float above = w.y - ${RING.toFixed(2)};
  float ring = (above > 0.0 ? exp(-above * 0.3) : exp(above * 1.3)) * 1.7;
  float pool = exp(-dz * dz * 0.3) * exp(-max(w.y - ${GROUND.toFixed(2)}, 0.0) * 0.4) * 2.4 * side;
  float low = exp(-max(w.y - ${GROUND.toFixed(2)}, 0.0) * 0.9) * 0.3;
  col += base * vec3(1.0, 0.48, 0.16) * (ring * (0.35 + 0.65 * side) + pool + low) * uWarm * 1.25;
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
  float mortar = clamp(step(f.x, 0.014) + step(f.y, 0.014), 0.0, 1.0);
  vec3 block = vec3(0.62, 0.27, 0.13) * (0.8 + 0.35 * churchHash(vec2(row, col)));
  // Each block lighter at its top, shaded under the course above; mortar recessed and dark.
  block *= mix(0.72, 1.06, smoothstep(0.0, 0.2, f.y));
  block = mix(block, vec3(0.3, 0.29, 0.27), mortar);
  // Splashes and dust at the foot of the wall, and a shade where it meets the columns.
  float ends = min(vAt.x, vWall.x - vAt.x);
  float ao = (1.0 - 0.35 * exp(-vAt.y * 2.2)) * (1.0 - 0.3 * exp(-ends * 3.0));
  block *= ao;
  // The render: warm white, the trowel's waves in it (they show under the grazing light).
  vec2 rp = vec2(vW.x + vW.z, vW.y);
  float trowel = churchNoise(rp * 2.3) * 0.6 + churchNoise(rp * 9.0) * 0.3 + churchHash(floor(rp * 60.0)) * 0.1;
  vec3 render = vec3(0.74, 0.71, 0.66) * (0.86 + 0.2 * trowel) * (1.0 - 0.2 * exp(-vAt.y * 3.0));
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
    // Underside: the corrugated steel while it is a site, then cedar boards along the slope.
    float rib = smoothstep(0.35, 0.5, abs(fract(vW.z / 0.25) - 0.5));
    vec3 steel = vec3(0.36, 0.38, 0.41) * (0.8 + 0.25 * rib);
    float board = fract(vW.z / 0.15);
    vec3 cedar = vec3(0.56, 0.27, 0.11) * (0.75 + 0.35 * churchHash(vec2(floor(vW.z / 0.15), 3.0)));
    cedar *= (0.8 + 0.2 * smoothstep(0.0, 0.1, board)) * (0.9 + 0.2 * churchNoise(vec2(vW.x * 0.6, vW.z * 7.0)));
    base = mix(steel, cedar, uRender);
  }
  vec3 col = churchLight(base, n, vW);
  // The cedar catches the uplight from the eaves up towards the ridge, warmest near the eaves.
  float eaves = exp(-max(vW.y - ${KNEE.toFixed(2)}, 0.0) * 0.6);
  col += base * vec3(1.0, 0.55, 0.24) * (0.45 + 2.2 * eaves) * uWarm * uRender * step(n.y, 0.2);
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
  vec3 base = vec3(0.12, 0.12, 0.125) * (0.9 + 0.12 * churchNoise(vW.xz * 0.9) + 0.06 * churchNoise(vW.xz * 6.0));
  // Axes 1 to 6 every 6 m, and the nave's centre line.
  float dz = abs(mod(vW.z - ${Z1.toFixed(2)} + 3.0, 6.0) - 3.0);
  float joint = (1.0 - smoothstep(0.0, 0.03, dz)) * step(vW.z, ${(Z1 + 0.1).toFixed(2)}) * step(${(Z6 - 0.1).toFixed(2)}, vW.z);
  joint = max(joint, 1.0 - smoothstep(0.0, 0.03, abs(vW.x)));
  base *= 1.0 - 0.45 * joint;
  vec3 col = churchLight(base, normalize(vN), vW);
  // A satin sheen down the aisle, where the warm light falls along it.
  // Polished: the warm pools of the walls and a sheen down the aisle, smeared along the floor.
  float dzf = abs(mod(vW.z - ${Z1.toFixed(2)} + 3.0, 6.0) - 3.0);
  float pools = exp(-dzf * dzf * 0.5) * smoothstep(3.5, 6.8, abs(vW.x));
  col += vec3(1.0, 0.52, 0.2) * uWarm * (0.1 * pools + 0.05 * (1.0 - smoothstep(0.0, 2.5, abs(vW.x))));
  gl_FragColor = vec4(churchFog(col, vW), 1.0);
}`;

/** The site's ground over the rock: sand, mortar droppings, wet patches, block dust. */
const DIRT_FRAGMENT = /* glsl */ `
${COMMON}
varying vec3 vColor;
varying vec3 vN;
varying vec3 vW;
void main() {
  churchDither(uShow);
  float big = churchNoise(vW.xz * 0.35);
  float mid = churchNoise(vW.xz * 1.7);
  float fine = churchHash(floor(vW.xz * 40.0));
  // Holes in it where the rock shows, more of it along the walls where the work is.
  float wall = smoothstep(2.5, 6.5, abs(vW.x));
  vec3 sand = vec3(0.3, 0.22, 0.15);
  vec3 mortar = vec3(0.33, 0.31, 0.28);
  vec3 dust = vec3(0.45, 0.22, 0.13);
  vec3 base = mix(sand, mortar, smoothstep(0.55, 0.75, mid));
  base = mix(base, dust, wall * smoothstep(0.6, 0.85, churchNoise(vW.xz * 3.1)) * 0.7);
  base *= 0.75 + 0.3 * fine;
  // Wet patches, and the rock showing through in places.
  base *= 1.0 - 0.3 * smoothstep(0.62, 0.85, churchNoise(vW.xz * 0.8 + 7.0));
  base = mix(base, vec3(0.1, 0.11, 0.12), (1.0 - smoothstep(0.25, 0.45, big)) * (1.0 - wall));
  vec3 lit = churchLight(base, normalize(vN), vW) * vec3(1.1, 1.0, 0.86);
  gl_FragColor = vec4(churchFog(lit, vW), 1.0);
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
  // Sand heaps and a mortar box by the walls.
  for (const [x, z, r] of [
    [-5.2, -62.5, 1.0],
    [5.0, -67.5, 0.8],
  ] as const) {
    site.push({ at: [x, ROCK + 0.18, z], size: [r * 1.8, 0.36, r * 1.6], color: 0x6e5a40 });
    site.push({
      at: [x + 0.2, ROCK + 0.42, z - 0.1],
      size: [r * 1.0, 0.24, r * 0.9],
      color: 0x75614a,
    });
  }
  site.push({ at: [4.6, ROCK + 0.14, -59.2], size: [1.3, 0.28, 0.8], color: 0x3c3a37 });
  site.push({ at: [4.6, ROCK + 0.27, -59.2], size: [1.2, 0.02, 0.7], color: 0x8a8781 });
  const siteMat = finish();
  group.add(instanced(box, siteMat, site));
  const dirtUniforms = uniformsFor();
  group.add(
    instanced(
      box,
      new THREE.ShaderMaterial({
        vertexShader: FINISH_VERTEX,
        fragmentShader: DIRT_FRAGMENT,
        uniforms: dirtUniforms,
      }),
      [{ at: [0, ROCK + 0.015, (Z1 + Z7) / 2], size: [HALF * 2 + 3, 0.01, Math.abs(Z7 - Z1) + 3] }],
    ),
  );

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
  for (const x of [A, F])
    strips.push({
      at: [x - Math.sign(x) * 0.2, KNEE - 0.55, (Z1 + Z6) / 2],
      size: [0.05, 0.03, Math.abs(Z6 - Z1)],
      color: lamp,
    });
  const framesMat = finish();
  group.add(instanced(box, framesMat, [...frames, ...strips]));

  // Pews either side of a 3.2 m aisle, and the chancel's two steps.
  const wood = 0x5e3a20;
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
    dirtUniforms,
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
      dirtUniforms.uShow.value = s.site;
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
