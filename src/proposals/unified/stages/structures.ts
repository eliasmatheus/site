/**
 * The structural design of a small church, on the plateau over the bay, as its skeleton stands
 * before the walls: cast-in-place reinforced concrete throughout (docs in the round's MEMORIAL.md,
 * outside the repository). Six gabled portal frames 6 m apart carry concrete purlins; eaves beams
 * and a ring beam at +5.00 brace them along the nave; a lower chancel with a slab closes it at the
 * back; an independent bell tower stands left of the facade; every column sits on a pad footing,
 * tied at the floor by ground beams. Everything is a member between two points, drawn as one
 * instanced box. Under it, the drawing it came from: the axes in dash-dot lines with their
 * bubbles, the footings outlined on the ground, the bay dimensions, and a tag on every member
 * (name and section, in cm, as on the drawing). His lamp is what reveals it: the frame falls back
 * to a dim silhouette outside its reach, the edges of what it touches draw themselves, and the
 * tags come up where it points, readable at any size.
 *
 * Owner: Opus. Colours with Astra (moods and the values marked below).
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { knotIndex } from '../core/journey';
import { newPose, poseAt } from '../core/flight';
import { attachInsideOutside } from './inside-outside';

type P = readonly [number, number, number];
interface Beam {
  a: P;
  b: P;
  /** Section of the box, metres: `w` along its local X, `d` along its local Z (see `member`). */
  w: number;
  d: number;
}

/** The rock of the plateau, where the footings bear: the skeleton stands before the backfill. */
const ROCK = 0.2;
/** Floor level (0.00 on the drawing): the top of the ground beams, 70 cm over the rock. */
const GROUND = 0.9;
/** Pad footings: a 25 cm base (h0) and a 25 cm chamfer (h1), as on his setting-out plan. */
const H0 = 0.25;
const H1 = 0.25;
/** The knee of every portal frame, +10.00. */
const KNEE = GROUND + 10;
/** Roof pitch, 30 %: the ridge at +12.10. */
const PITCH = 0.3;
const HALF = 7;
const RIDGE = KNEE + HALF * PITCH;
/** Ring beam at +5.00, above the door. */
const RING = GROUND + 5;
/** Chancel beams and slab, top at +7.00. */
const CHANCEL = GROUND + 7;
/** Shifted forward (+68 m) so the church sits directly after the opening circle, before the bay. */
const Z_SHIFT = 68;
/** Axes 1 to 6: the portal frames, 6 m apart (axis 1 is the facade, axis 6 the chancel arch). */
const FRAMES = [-120, -126, -132, -138, -144, -150].map((z) => z + Z_SHIFT);
const Z1 = FRAMES[0] ?? -52;
const Z6 = FRAMES[FRAMES.length - 1] ?? -82;
/** Axis 7: the back of the chancel. */
const Z7 = Z6 - 6;
/** Axes A to F across: the portal columns, the door columns, the chancel columns. */
const AXES_X = { A: -HALF, B: -4, C: -2.4, D: 2.4, E: 4, F: HALF } as const;
/** The bell tower, left of the facade, its own structure (a joint of 1.7 m to the nave). */
const TOWER_X = [-13.5, -9] as const;
const TOWER_Z = [Z1, Z1 - 4.5] as const;
const TOWER_LEVELS = [5, 9, 13, 17, 21].map((y) => GROUND + y - 1);
const TOWER_APEX = GROUND + 24;

/**
 * Every member of the frame, with its name and section (cm) for the tags: the same list as the
 * memorial. A section is width × depth: for a beam, depth is the vertical one; for a column, the
 * first figure is across the nave (X) and the second along it (Z).
 */
interface Member {
  name: string;
  size: string;
  beams: Beam[];
}

/** A member along X or in the plane of a frame: `h` is its depth, `b` its width (along Z). */
const inFrame = (a: P, b: P, bw: number, h: number): Beam => ({ a, b, w: h, d: bw });
/** A member along Z: `b` its width (along X), `h` its depth. */
const alongNave = (a: P, b: P, bw: number, h: number): Beam => ({ a, b, w: bw, d: h });
/** A column, `dx` across the nave, `dz` along it, from the top of its footing to `top`. */
const column = (x: number, z: number, top: number, dx: number, dz: number): Beam => ({
  a: [x, ROCK + H0, z],
  b: [x, top, z],
  w: dx,
  d: dz,
});
/** The underside of the rafter's axis at a given x. */
const rafterY = (x: number): number => KNEE + (HALF - Math.abs(x)) * PITCH;

function members(): Member[] {
  const list: Member[] = [];
  const add = (name: string, size: string, ...beams: Beam[]): void => {
    list.push({ name, size, beams });
  };
  const { A, B, C, D, E, F } = AXES_X;
  // Columns, numbered as on a setting-out plan: axis by axis, from A to F.
  let n = 1;
  FRAMES.forEach((z, i) => {
    add(`P${n++}`, '25×60', column(A, z, KNEE + 0.3, 0.6, 0.25));
    if (i === 0) {
      // The facade's door columns, up to the rafter: they take the wind on the gable.
      add(`P${n++}`, '20×40', column(C, z, rafterY(C), 0.2, 0.4));
      add(`P${n++}`, '20×40', column(D, z, rafterY(D), 0.2, 0.4));
    }
    if (i === FRAMES.length - 1) {
      // The chancel arch columns, up to the rafter as well.
      add(`P${n++}`, '25×40', column(B, z, rafterY(B), 0.25, 0.4));
      add(`P${n++}`, '25×40', column(E, z, rafterY(E), 0.25, 0.4));
    }
    add(`P${n++}`, '25×60', column(F, z, KNEE + 0.3, 0.6, 0.25));
  });
  add(`P${n++}`, '25×25', column(B, Z7, CHANCEL, 0.25, 0.25));
  add(`P${n++}`, '25×25', column(E, Z7, CHANCEL, 0.25, 0.25));
  for (const z of TOWER_Z)
    for (const x of TOWER_X) add(`P${n++}`, '30×30', column(x, z, TOWER_LEVELS[4] ?? 21, 0.3, 0.3));
  // The portal frames' rafters, one per axis, at 30 %.
  FRAMES.forEach((z, i) => {
    add(
      `V${i + 1}`,
      '25×60',
      inFrame([A, KNEE, z], [0, RIDGE, z], 0.25, 0.6),
      inFrame([F, KNEE, z], [0, RIDGE, z], 0.25, 0.6),
    );
  });
  // Along the nave: eaves beams at the knee and the ring beam at +5.00.
  add('V7', '20×50', alongNave([A, KNEE - 0.25, Z1], [A, KNEE - 0.25, Z6], 0.2, 0.5));
  add('V8', '20×50', alongNave([F, KNEE - 0.25, Z1], [F, KNEE - 0.25, Z6], 0.2, 0.5));
  add('V9', '20×40', alongNave([A, RING - 0.2, Z1], [A, RING - 0.2, Z6], 0.2, 0.4));
  add('V10', '20×40', alongNave([F, RING - 0.2, Z1], [F, RING - 0.2, Z6], 0.2, 0.4));
  // The facade's ring beam, over the door too (its lintel).
  add('V11', '20×50', inFrame([A, RING, Z1], [F, RING, Z1], 0.2, 0.5));
  // The chancel: the arch beam, its sides and its back, and the slab on them.
  add('V12', '20×65', inFrame([B, CHANCEL - 0.325, Z6], [E, CHANCEL - 0.325, Z6], 0.2, 0.65));
  add('V13', '20×50', alongNave([B, CHANCEL - 0.25, Z6], [B, CHANCEL - 0.25, Z7], 0.2, 0.5));
  add('V14', '20×50', alongNave([E, CHANCEL - 0.25, Z6], [E, CHANCEL - 0.25, Z7], 0.2, 0.5));
  add('V15', '20×50', inFrame([B, CHANCEL - 0.25, Z7], [E, CHANCEL - 0.25, Z7], 0.2, 0.5));
  add(
    'L1',
    'h=10',
    alongNave([0, CHANCEL - 0.05, Z6 - 0.1], [0, CHANCEL - 0.05, Z7 + 0.1], 8, 0.1),
  );
  // Purlins on the rafters, the middle one at the ridge.
  [-4.67, -2.33, 0, 2.33, 4.67].forEach((x, i) => {
    const y = rafterY(x) + 0.3 / Math.cos(Math.atan(PITCH)) + 0.15;
    add(`T${i + 1}`, '15×30', alongNave([x, y, Z1], [x, y, Z6], 0.15, 0.3));
  });
  // Foundation beams, their top at the floor, from column to column: along both rows, along the
  // facade, the chancel and its arch, and across the nave on every frame, where they also tie the
  // footings against the frames' outward thrust. Below the floor: the nave stays a clear span.
  const gy = GROUND - 0.2;
  add('VB1', '20×40', alongNave([A, gy, Z1], [A, gy, Z6], 0.2, 0.4));
  add('VB2', '20×40', alongNave([F, gy, Z1], [F, gy, Z6], 0.2, 0.4));
  add('VB3', '20×40', inFrame([A, gy, Z1], [F, gy, Z1], 0.2, 0.4));
  add('VB4', '20×40', inFrame([A, gy, Z6], [F, gy, Z6], 0.2, 0.4));
  add('VB5', '20×40', alongNave([B, gy, Z6], [B, gy, Z7], 0.2, 0.4));
  add('VB6', '20×40', alongNave([E, gy, Z6], [E, gy, Z7], 0.2, 0.4));
  add('VB7', '20×40', inFrame([B, gy, Z7], [E, gy, Z7], 0.2, 0.4));
  FRAMES.slice(1, -1).forEach((z, i) => {
    add(`VB${9 + i}`, '20×40', inFrame([A, gy, z], [F, gy, z], 0.2, 0.4));
  });
  // The tower: a ring of beams every 4 m, the bell slab at +16.00, a pyramid roof of four rafters.
  const [x0, x1] = TOWER_X;
  const [z0, z1] = TOWER_Z;
  const ring = (y: number, bw: number, h: number): Beam[] => [
    inFrame([x0, y, z0], [x1, y, z0], bw, h),
    inFrame([x0, y, z1], [x1, y, z1], bw, h),
    alongNave([x0, y, z0], [x0, y, z1], bw, h),
    alongNave([x1, y, z0], [x1, y, z1], bw, h),
  ];
  add('VB8', '20×40', ...ring(gy, 0.2, 0.4));
  TOWER_LEVELS.forEach((y, i) => add(`V${16 + i}`, '20×40', ...ring(y - 0.2, 0.2, 0.4)));
  const bell = TOWER_LEVELS[3] ?? 17;
  add(
    'L2',
    'h=10',
    alongNave(
      [(x0 + x1) / 2, bell - 0.05, z0 - 0.1],
      [(x0 + x1) / 2, bell - 0.05, z1 + 0.1],
      4.3,
      0.1,
    ),
  );
  const top = TOWER_LEVELS[4] ?? 21;
  const apex: P = [(x0 + x1) / 2, TOWER_APEX, (z0 + z1) / 2];
  add(
    'V21',
    '15×30',
    ...[x0, x1].flatMap((x) =>
      [z0, z1].map((z) => ({ a: [x, top, z] as P, b: apex, w: 0.15, d: 0.3 })),
    ),
  );
  return list;
}

/**
 * Where a member's tag goes: on a column, on the face towards the middle of the nave at his
 * height; on a beam or slab, just under it, a little way along (purlins staggered so their tags
 * do not stack).
 */
function labelAt(m: Member): P | null {
  const first = m.beams[0];
  if (!first) return null;
  const [ax, ay, az] = first.a;
  const [bx, by, bz] = first.b;
  if (ax === bx && az === bz) {
    const inward = ax < 0 ? 1 : -1;
    const y = Math.min(by - 1.2, GROUND + 7.3);
    return [ax + inward * (first.w / 2 + 0.05), y, az + first.d / 2 + 0.05];
  }
  const purlin = /^T(\d)$/.exec(m.name);
  const t = purlin
    ? Number(purlin[1]) / 6
    : m.name.startsWith('V') && Number(m.name.slice(1)) <= 6
      ? 0.35
      : 0.5;
  const x = ax + (bx - ax) * t;
  const y = ay + (by - ay) * t;
  const z = az + (bz - az) * t;
  const under = Math.max(first.w, first.d) > 1 ? 0.15 : Math.min(first.w, first.d) / 2 + 0.35;
  // A slab's tag sits a quarter of the way across it, clear of the beam's at its middle.
  const across = Math.max(first.w, first.d) > 1 ? first.w / 4 : 0;
  return [x + across, y - under, z];
}

/** Pad footings under every column (cm): the portal frames', the door and chancel ones, the tower's. */
const FOOTINGS: { at: [number, number]; size: number; name: string }[] = (() => {
  const out: { at: [number, number]; size: number; name: string }[] = [];
  const { A, B, C, D, E, F } = AXES_X;
  let n = 1;
  const pad = (x: number, z: number, size: number): void => {
    out.push({ at: [x, z], size, name: `S${n++}` });
  };
  FRAMES.forEach((z, i) => {
    pad(A, z, 150);
    if (i === 0) {
      pad(C, z, 100);
      pad(D, z, 100);
    }
    if (i === FRAMES.length - 1) {
      pad(B, z, 120);
      pad(E, z, 120);
    }
    pad(F, z, 150);
  });
  pad(B, Z7, 100);
  pad(E, Z7, 100);
  for (const z of TOWER_Z) for (const x of TOWER_X) pad(x, z, 180);
  return out;
})();

const LINE_VERTEX = /* glsl */ `
attribute float aDist;
varying vec3 vWorld;
varying float vDist;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vDist = aDist;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const LINE_FRAGMENT = /* glsl */ `
uniform vec3 uLampPos, uColor;
uniform float uReach, uOn;
varying vec3 vWorld;
varying float vDist;
void main() {
  // Dash-dot, as axis lines are drawn: a long dash, a gap, a dot, a gap (2 m period).
  float k = mod(vDist, 2.0);
  float on = step(k, 1.3) + step(1.55, k) * step(k, 1.7);
  if (on < 0.5) discard;
  float near = 1.0 - smoothstep(uReach * 0.35, uReach, distance(vWorld, uLampPos));
  gl_FragColor = vec4(uColor * near * uOn, 1.0);
}`;

export interface Church {
  group: THREE.Group;
  update(o: {
    lampPos: THREE.Vector3;
    lampDir: THREE.Vector3;
    camera: THREE.PerspectiveCamera;
    presence: number;
    dt: number;
    /** 0 to 1: how far the frame has come out of the haze. */
    emerge: number;
    fogColor: THREE.Color;
    /** His shadow: where it stands (world, his waist), how present (0 to 1), and the time. */
    ghost: { at: THREE.Vector3; opacity: number; time: number };
  }): void;
}

/**
 * The knee of a portal frame, the joint his lamp climbs to in the nave: the column (25×60, its
 * depth across the nave), the rafter leaving it at 30 % (25×60) and the eaves beam along the nave
 * (20×50), as at the top of every column of axes A and F. A piece to recognise later, under the
 * product he rebuilt (stages/rebuild.ts, Neon).
 *
 * Origin at the node, on the column's axis, at the rafter's axis; the column goes down (-Y), the
 * rafter rises along +X, the eaves beam runs along -Z, `reach` metres each. Pass a material for
 * the concrete, or it makes the church's. `members: false` leaves the group empty (kept for
 * callers that only want the node's place).
 */
export function createJoint(
  material: THREE.Material = new THREE.MeshStandardMaterial({
    color: 0x8e9ba5,
    roughness: 0.82,
    metalness: 0,
  }),
  reach = 3,
  { members = true }: { members?: boolean } = {},
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'joint';
  if (!members) return group;
  const box = new THREE.BoxGeometry(1, 1, 1);
  const part = (name: string, size: P, at: P, turn = 0): THREE.Mesh => {
    const m = new THREE.Mesh(box, material);
    m.name = name;
    m.scale.set(...size);
    m.position.set(...at);
    m.rotation.z = turn;
    group.add(m);
    return m;
  };
  part('column', [0.6, reach + 0.3, 0.25], [0, -(reach - 0.3) / 2, 0]);
  const slope = Math.atan(PITCH);
  part(
    'rafter',
    [reach, 0.6, 0.25],
    [(Math.cos(slope) * reach) / 2, (Math.sin(slope) * reach) / 2, 0],
    slope,
  );
  part('eaves beam', [0.2, 0.5, reach], [0, -0.25, -reach / 2]);
  return group;
}

/** The knees his lamp climbs to (world, inner corner): the first pass (axis 5), the second (6). */
export const JOINT_FIRST = new THREE.Vector3(-HALF + 0.3, KNEE - 0.3, FRAMES[4] ?? -76);
export const JOINT_SECOND = new THREE.Vector3(-HALF + 0.3, KNEE - 0.3, FRAMES[5] ?? -82);

/** His shadow from the first pass (core/shadow.ts), handed over once the suit has loaded. */
let shadowMap: THREE.Texture | null = null;
let onShadow: ((map: THREE.Texture) => void) | null = null;
export function engraveShadow(map: THREE.Texture): void {
  shadowMap = map;
  onShadow?.(map);
}

/** Where his shadow stood the second time: the last frame (axis 6). */
const SHADOW_Z = FRAMES[FRAMES.length - 1] ?? -150;

export function createChurch(): Church {
  const group = new THREE.Group();
  const all = members();
  const beams = all.flatMap((m) => m.beams);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshStandardMaterial({ color: 0x8e9ba5, roughness: 0.82, metalness: 0 });
  // His lamp reveals the frame: outside its reach the concrete keeps only `uFloor` of its light;
  // what it touches gets a cold edge of light and its arrises drawn, as on a drawing.
  const reveal = {
    uLampPos: { value: new THREE.Vector3() },
    uLampDir: { value: new THREE.Vector3(0, 0, -1) },
    uReach: { value: 20 },
    uFloor: { value: 1 },
    /** 0 hidden in the fog, 1 fully there: the frame comes out of the haze as he takes off. */
    uEmerge: { value: 1 },
    uFogTint: { value: new THREE.Color() },
    uInk: { value: new THREE.Color(0.62, 0.9, 1.2) },
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, reveal);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vRevealWorld;\nvarying vec2 vRevealUv;',
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vec4 revealWp = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  revealWp = instanceMatrix * revealWp;
#endif
vRevealWorld = (modelMatrix * revealWp).xyz;
vRevealUv = uv;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uLampPos, uLampDir, uInk;
uniform float uReach, uFloor, uEmerge;
uniform vec3 uFogTint;
varying vec3 vRevealWorld;
varying vec2 vRevealUv;`,
      )
      .replace(
        '#include <dithering_fragment>',
        `{
  vec3 toP = vRevealWorld - uLampPos;
  float d = length(toP);
  float cone = smoothstep(0.5, 0.86, dot(toP / max(d, 1e-3), uLampDir));
  float near = 1.0 - smoothstep(uReach * 0.25, uReach * 0.5, d);
  float lit = max(near, cone) * (1.0 - smoothstep(uReach * 0.55, uReach, d));
  gl_FragColor.rgb *= mix(uFloor, 1.0, lit);
  // The arrises of every face it touches, drawn in the drawing's ink.
  vec2 e = min(vRevealUv, 1.0 - vRevealUv);
  vec2 w = fwidth(vRevealUv) * 1.4;
  float edge = 1.0 - smoothstep(0.0, 1.0, min(e.x / w.x, e.y / w.y));
  gl_FragColor.rgb += uInk * edge * lit * (1.0 - uFloor * 0.6) * 0.95;
  gl_FragColor.rgb = mix(uFogTint, gl_FragColor.rgb, uEmerge);
}
#include <dithering_fragment>`,
      );
  };
  attachInsideOutside(mat);
  const mesh = new THREE.InstancedMesh(box, mat, beams.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0);
  beams.forEach((bm, i) => {
    a.set(...bm.a);
    b.set(...bm.b);
    dir.subVectors(b, a);
    const len = dir.length();
    dir.normalize();
    q.setFromUnitVectors(Y, dir);
    mid.addVectors(a, b).multiplyScalar(0.5);
    sc.set(bm.w, len, bm.d);
    m.compose(mid, q, sc);
    mesh.setMatrixAt(i, m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  group.add(mesh);

  // The footings, in sight on the rock: each a square base (h0) and a chamfer up to the column
  // (h1), the same concrete and the same program as the frame.
  const chamfer = new THREE.CylinderGeometry(0.5 * 0.4 * Math.SQRT2, 0.5 * Math.SQRT2, 1, 4, 1);
  chamfer.rotateY(Math.PI / 4);
  const pads = new THREE.InstancedMesh(box, mat, FOOTINGS.length);
  const tops = new THREE.InstancedMesh(chamfer, mat, FOOTINGS.length);
  const unit = new THREE.Quaternion();
  FOOTINGS.forEach((f, i) => {
    const size = f.size / 100;
    m.compose(mid.set(f.at[0], ROCK + H0 / 2, f.at[1]), unit, sc.set(size, H0, size));
    pads.setMatrixAt(i, m);
    m.compose(mid.set(f.at[0], ROCK + H0 + H1 / 2, f.at[1]), unit, sc.set(size, H1, size));
    tops.setMatrixAt(i, m);
  });
  group.add(pads, tops);

  // The drawing: column axes on the ground, dash-dot, one per row and one per frame.
  const axis: number[] = [];
  const dist: number[] = [];
  const seg = (p: P, q2: P): void => {
    const len = Math.hypot(q2[0] - p[0], q2[1] - p[1], q2[2] - p[2]);
    // Split into short pieces so the dash pattern can run along it.
    const n = Math.max(1, Math.ceil(len / 0.25));
    for (let i = 0; i < n; i++) {
      const t0 = i / n;
      const t1 = (i + 1) / n;
      axis.push(
        p[0] + (q2[0] - p[0]) * t0,
        p[1] + (q2[1] - p[1]) * t0,
        p[2] + (q2[2] - p[2]) * t0,
        p[0] + (q2[0] - p[0]) * t1,
        p[1] + (q2[1] - p[1]) * t1,
        p[2] + (q2[2] - p[2]) * t1,
      );
      dist.push(len * t0, len * t1);
    }
  };
  const gy = ROCK + 0.03;
  // Axes A to F along the nave, 1 to 7 across it, a little past the outermost columns.
  for (const x of Object.values(AXES_X)) seg([x, gy, Z1 + 5], [x, gy, Z7 - 3]);
  for (const z of [...FRAMES, Z7]) seg([-HALF - 3, gy, z], [HALF + 6, gy, z]);
  for (const x of TOWER_X) seg([x, gy, Z1 + 5], [x, gy, (TOWER_Z[1] ?? Z1) - 3]);
  const ag = new THREE.BufferGeometry();
  ag.setAttribute('position', new THREE.Float32BufferAttribute(axis, 3));
  ag.setAttribute('aDist', new THREE.Float32BufferAttribute(dist, 1));
  const lineUniforms = {
    uLampPos: { value: new THREE.Vector3() },
    uColor: { value: new THREE.Color(0.74, 1.15, 1.62) },
    uReach: { value: 16 },
    uOn: { value: 0 },
  };
  const axes = new THREE.LineSegments(
    ag,
    new THREE.ShaderMaterial({
      vertexShader: LINE_VERTEX,
      fragmentShader: LINE_FRAGMENT,
      uniforms: lineUniforms,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  axes.frustumCulled = false;
  group.add(axes);

  // The dimension lines (solid: the dash pattern never starts).
  const dims: number[] = [];
  const dimDist: number[] = [];
  const line = (p: P, q2: P): void => {
    dims.push(...p, ...q2);
    dimDist.push(0.2, 0.2);
  };
  // On the rock beyond row F, as on a plan: the dimension line, a tick at every axis.
  {
    const x = HALF + 2.5;
    const y = ROCK + 0.04;
    line([x, y, Z1], [x, y, Z7]);
    for (const z of [...FRAMES, Z7]) line([x - 0.3, y, z + 0.3], [x + 0.3, y, z - 0.3]);
  }
  const dg = new THREE.BufferGeometry();
  dg.setAttribute('position', new THREE.Float32BufferAttribute(dims, 3));
  dg.setAttribute('aDist', new THREE.Float32BufferAttribute(dimDist, 1));
  group.add(
    new THREE.LineSegments(
      dg,
      new THREE.ShaderMaterial({
        vertexShader: LINE_VERTEX,
        fragmentShader: LINE_FRAGMENT,
        uniforms: lineUniforms,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  );

  // Tags: every member near his way has one, its name and section as a draughtsman would letter
  // them. They keep a readable size on screen at any distance and show only where the lamp is.
  interface Tag {
    sprite: THREE.Sprite;
    at: THREE.Vector3;
    /** Height on screen, CSS px, on a wide and on a narrow screen. */
    px: [number, number];
    shown: number;
  }
  const tags: Tag[] = [];
  const font = '"JetBrains Mono Variable", ui-monospace, monospace';
  const tag = (name: string, size: string, at: P, px: [number, number], bubble = false): void => {
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const fs = 44;
    ctx.font = `600 ${fs}px ${font}`;
    const gap = name && size ? ctx.measureText('  ').width : 0;
    const wName = ctx.measureText(name).width;
    const wSize = size ? ctx.measureText(size).width : 0;
    const padX = 18;
    c.width = Math.ceil(bubble ? fs * 1.7 : wName + gap + wSize + padX * 2 + 8);
    c.height = Math.ceil(bubble ? fs * 1.7 : fs * 1.6);
    ctx.font = `600 ${fs}px ${font}`;
    ctx.textBaseline = 'middle';
    // Lettered as on the drawing, not stuck on it: no plate, a soft dark halo for the night
    // behind, the name in the drawing's coral, the section in its ink, a hairline under both
    // that runs back to the member.
    ctx.shadowColor = 'rgba(3, 8, 14, 0.85)';
    ctx.shadowBlur = 10;
    if (bubble) {
      ctx.strokeStyle = 'rgba(231, 246, 255, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(c.width / 2, c.height / 2, c.width / 2 - 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#e7f6ff';
      ctx.textAlign = 'center';
      ctx.fillText(name, c.width / 2, c.height / 2 + 2);
    } else {
      const y = c.height / 2 - 2;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ff9b6b';
      ctx.fillText(name, 8 + padX, y);
      ctx.fillStyle = '#e7f6ff';
      ctx.fillText(size, 8 + padX + wName + gap, y);
      ctx.shadowBlur = 4;
      ctx.strokeStyle = 'rgba(231, 246, 255, 0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, c.height - 7);
      ctx.lineTo(c.width - 4, c.height - 7);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const sm = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      opacity: 0,
      fog: false,
    });
    const sprite = new THREE.Sprite(sm);
    // Anchored at the start of its hairline (bottom left), so the line runs from the member.
    if (!bubble) sprite.center.set(0, 0.12);
    sprite.position.set(...at);
    sprite.renderOrder = 8;
    sprite.userData['aspect'] = c.width / c.height;
    group.add(sprite);
    tags.push({ sprite, at: sprite.position, px, shown: 0 });
  };
  const build = (): void => {
    // Bubbles: numbers beyond the right row, letters in front of the facade.
    [...FRAMES, Z7].forEach((z, i) =>
      tag(String(i + 1), '', [HALF + 7, ROCK + 0.6, z], [24, 20], true),
    );
    for (const [k, x] of Object.entries(AXES_X))
      tag(k, '', [x, ROCK + 0.6, Z1 + 6], [24, 20], true);
    // Every member, at the place a draughtsman would letter it.
    for (const m of all) {
      const at = labelAt(m);
      if (at)
        tag(
          m.name,
          m.size,
          at,
          m.name.startsWith('P') || m.name.startsWith('V') ? [19, 16] : [18, 15],
        );
    }
    for (const f of FOOTINGS) {
      const h = f.size / 200;
      tag(f.name, `${f.size}×${f.size}`, [f.at[0] + h, ROCK + H0, f.at[1] + h], [17, 14]);
    }
    // Bay dimensions (cm), centre of each bay, on the dimension line; the span, by the facade.
    const zs = [...FRAMES, Z7];
    for (let i = 0; i < zs.length - 1; i++) {
      const z = ((zs[i] ?? 0) + (zs[i + 1] ?? 0)) / 2;
      tag('', '600', [HALF + 2.6, ROCK + 0.3, z], [17, 14]);
    }
    tag('', '1400', [-1, ROCK + 0.4, Z1 + 2.5], [17, 14]);
  };
  // The tags wait for the drawing font.
  if (document.fonts?.load) {
    void document.fonts.load('600 44px "JetBrains Mono Variable"').then(build).catch(build);
  } else build();

  const toTag = new THREE.Vector3();
  const ndc = new THREE.Vector3();
  let viewer: THREE.PerspectiveCamera | null = null;
  /** On screen, and not under the header or the words of the stop. */
  const clear = (at: THREE.Vector3): boolean => {
    if (!viewer) return false;
    ndc.copy(at).project(viewer);
    if (ndc.z > 1 || Math.abs(ndc.x) > 0.92 || Math.abs(ndc.y) > 0.92) return false;
    const x = (ndc.x + 1) / 2;
    const y = (1 - ndc.y) / 2;
    if (y < 0.12) return false;
    if (viewer.aspect < 1) return y < 0.64;
    return !(x < 0.48 && y > 0.6) && !(x > 0.8 && y < 0.32);
  };
  const order: { t: Tag; d: number }[] = [];
  let shadow: THREE.Mesh | null = null;
  // Made as soon as the silhouette exists (before the shaders are compiled at the gate).
  const makeShadow = (map: THREE.Texture): void => {
    if (shadow) return;
    // His size (the texture is 2 by 3), in ink, under the beam, beside where he will pass.
    shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.45, 2.18),
      new THREE.MeshBasicMaterial({
        color: 0x102334,
        alphaMap: map,
        transparent: true,
        depthWrite: false,
      }),
    );
    shadow.position.set(-1.7, 8.3, SHADOW_Z - 1.2);
    group.add(shadow);
  };
  if (shadowMap) makeShadow(shadowMap);
  else onShadow = makeShadow;
  return {
    group,
    update({ lampPos, lampDir, camera, presence, dt, emerge, fogColor, ghost }) {
      viewer = camera;
      if (shadow) {
        // Where he stood, still at it: upright, turned to whoever looks, a slow nod as it studies
        // the joint (no nod with reduced motion: the time stands still).
        shadow.position.copy(ghost.at);
        shadow.position.y += 0.1 + Math.sin(ghost.time * 0.7) * 0.03;
        shadow.rotation.y = Math.atan2(
          camera.position.x - shadow.position.x,
          camera.position.z - shadow.position.z,
        );
        shadow.rotation.x = -0.06 + Math.sin(ghost.time * 0.45) * 0.05;
        const m = shadow.material as THREE.MeshBasicMaterial;
        m.opacity = 0.88 * emerge * ghost.opacity;
        shadow.visible = m.opacity > 0.01;
      }
      lineUniforms.uLampPos.value.copy(lampPos);
      lineUniforms.uOn.value = presence;
      reveal.uLampPos.value.copy(lampPos);
      reveal.uLampDir.value.copy(lampDir);
      // Inside the stage the frame is dim where the lamp is not; seen from the sea, it is whole.
      reveal.uFloor.value = 1 - 0.8 * presence;
      reveal.uEmerge.value = emerge;
      reveal.uFogTint.value.copy(fogColor);
      group.visible = presence > 0.001 || lampPos.y < 70;
      // Which tags the lamp reaches: near it, or in its cone; at most a few at once, nearest first.
      const tall = camera.aspect < 1;
      const limit = tall ? 4 : 7;
      order.length = 0;
      for (const t of tags) {
        toTag.subVectors(t.at, lampPos);
        const d = toTag.length();
        const cone = toTag.dot(lampDir) / Math.max(d, 1e-3);
        const reach = d < 7 || (cone > 0.45 && d < 19);
        const cam = t.at.distanceTo(camera.position);
        if (presence > 0.05 && reach && cam < 26 && clear(t.at)) order.push({ t, d });
        else t.shown = Math.max(0, t.shown - dt * 3);
      }
      order.sort((x, y) => x.d - y.d);
      order.forEach(({ t }, i) => {
        t.shown = i < limit ? Math.min(1, t.shown + dt * 4) : Math.max(0, t.shown - dt * 3);
      });
      const tanH = Math.tan((camera.fov * Math.PI) / 360);
      const screenH = Math.max(1, innerHeight);
      for (const t of tags) {
        const sm = t.sprite.material;
        sm.opacity = presence * t.shown;
        t.sprite.visible = sm.opacity > 0.01;
        if (!t.sprite.visible) continue;
        // Constant size on screen: the world height that makes px CSS pixels at this distance.
        const d = t.at.distanceTo(camera.position);
        const h = ((tall ? t.px[1] : t.px[0]) * 2 * d * tanH) / screenH;
        const aspect = (t.sprite.userData['aspect'] as number | undefined) ?? 1;
        t.sprite.scale.set(h * aspect, h, 1);
      }
    },
  };
}

const smooth = (a: number, b: number, x: number): number => THREE.MathUtils.smoothstep(x, a, b);

export const structures: StageModule = {
  id: 'structures',
  owner: 'opus',
  create() {
    const church = createChurch();
    const group = new THREE.Group();
    group.add(church.group);
    // The island it stands on: a low, wide slab of dark rock just above the water, where the
    // footings bear (its top at 20 cm, ROCK).
    const island = new THREE.Mesh(
      new THREE.CylinderGeometry(26, 30, 0.4, 64, 1),
      new THREE.MeshStandardMaterial({ color: 0x111e29, roughness: 1, transparent: true }),
    );
    const islandMat = island.material;
    island.position.set(0, 0, -70);
    island.scale.set(1, 1, 1.05);
    group.add(island);
    // Behind the portrait and opening basalt canyon the church stays hidden; it emerges cleanly
    // out of the circle's light veil as he crosses `lift`, before the bay of four portals.
    const kAppear = knotIndex('lift') - 0.25;
    const kClear = knotIndex('lift') + 0.35;
    const from = knotIndex('door') - 0.5;
    const to = knotIndex('bay');
    // On the descent home it goes back into the haze so the second portrait has a clear horizon.
    const kGone = knotIndex('photograph');
    const kHome = knotIndex('descent');
    // His shadow stays where he stopped on the first pass, studying the joint, as he flies on;
    // by the second pass it has moved on to the next joint, still at it. It changes places while
    // both are out of sight, behind the camera.
    const kNave = knotIndex('nave');
    const kNave2 = knotIndex('nave2');
    const stood = newPose();
    poseAt(kNave, stood);
    const firstGhost = stood.pos.clone();
    const secondGhost = new THREE.Vector3(-1.7, 8.3, JOINT_SECOND.z - 1.2);
    const ghost = { at: new THREE.Vector3(), opacity: 0, time: 0 };
    return {
      group,
      update(f) {
        const presence =
          smooth(from - 0.5, from + 0.6, f.k) * (1 - smooth(to - 0.6, to + 0.4, f.k));
        // The frame stays in sight from the sea (it is the first thing he flies to) and from
        // the photograph; the drawing only near it.
        const emerge = smooth(kAppear, kClear, f.k) * (1 - smooth(kGone, kHome, f.k));
        group.visible = emerge > 0.01 && (f.camera.position.y < 80 || f.mood.water > 0.5);
        // The island leaves with the church as he goes out through the apse: seen from the bay
        // it read as a flat red-brown patch on the water (Elias's iPhone, Doors; Opus, 20/12).
        const islandOn = emerge * (1 - smooth(to - 0.6, to - 0.1, f.k));
        islandMat.opacity = islandOn;
        island.visible = islandOn > 0.005;
        ghost.at.copy(f.k < (kNave + kNave2) / 2 ? firstGhost : secondGhost);
        // No shadow: Elias read the two as defects in the church (20/12). The silhouette is no
        // longer made at the gate (core/app.ts), so nothing is drawn here.
        ghost.opacity = smooth(kNave + 0.08, kNave + 0.35, f.k);
        ghost.time = f.time;
        islandMat.depthWrite = islandOn > 0.98;
        church.update({
          lampPos: f.lampPos,
          lampDir: f.lampDir,
          camera: f.camera,
          presence,
          dt: f.dt,
          emerge,
          fogColor: f.fogColor,
          ghost,
        });
      },
    };
  },
};
