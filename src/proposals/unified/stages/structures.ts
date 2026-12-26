/**
 * The structural design of a small church, on the plateau over the bay, as its skeleton stands
 * before the walls: cast-in-place reinforced concrete throughout (docs in the round's MEMORIAL.md,
 * outside the repository). Six gabled portal frames 6 m apart carry concrete purlins; eaves beams
 * and a ring beam at +5.50 brace them along the nave; a lower chancel with a slab closes it at the
 * back (no bell tower: his churches seldom have one); every column sits on a pad footing,
 * tied at the floor by ground beams. Everything is a member between two points, drawn as one
 * instanced box. Under it, the drawing it came from: the axes in dash-dot lines with their
 * bubbles, the footings in sight on the rock, the bay dimensions, and a tag on every member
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
import type { PointerField } from '../core/pointer';
import { attachInsideOutside } from './inside-outside';
import { createLoadMaterial } from './church-load';
import { createRock } from './church-rock';
import { createBuild } from './church-build';
import { createLoadKeys } from './load-keys';
import {
  AXES_X,
  CHANCEL,
  FRAMES,
  GROUND,
  H0,
  H1,
  HALF,
  KNEE,
  PITCH,
  RIDGE,
  RING,
  ROCK,
  Z1,
  Z6,
  Z7,
  rafterY,
} from './church-plan';

type P = readonly [number, number, number];
interface Beam {
  a: P;
  b: P;
  /** Section of the box, metres: `w` along its local X, `d` along its local Z (see `member`). */
  w: number;
  d: number;
}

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
  // The portal frames' rafters, one per axis, at 30 %.
  FRAMES.forEach((z, i) => {
    add(
      `V${i + 1}`,
      '25×60',
      inFrame([A, KNEE, z], [0, RIDGE, z], 0.25, 0.6),
      inFrame([F, KNEE, z], [0, RIDGE, z], 0.25, 0.6),
    );
  });
  // Along the nave: eaves beams at the knee and the ring beam at +5.50.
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
    add(`VB${8 + i}`, '20×40', inFrame([A, gy, z], [F, gy, z], 0.2, 0.4));
  });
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

/** Pad footings under every column (cm): the portal frames', the door and the chancel ones. */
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
  return out;
})();

/** A piece of the structure: a member (index in `members()`) or a footing (in `FOOTINGS`). */
type Piece = { kind: 'member' | 'footing'; i: number };

/** The way a load takes down to the rock: the level (1 is where it starts) of every piece on it. */
interface LoadPath {
  members: Map<number, number>;
  footings: Map<number, number>;
  levels: number;
  names: Set<string>;
}

const isColumn = (b: Beam | undefined): boolean => !!b && b.a[0] === b.b[0] && b.a[2] === b.b[2];
const runsAlongX = (b: Beam): boolean => Math.abs(b.b[0] - b.a[0]) > Math.abs(b.b[2] - b.a[2]);

/** Does `c` (a column) carry `bm` (a beam): its axis under the beam, the beam within its height. */
function carries(bm: Beam, c: Beam): boolean {
  const [cx, , cz] = c.a;
  const dx = bm.b[0] - bm.a[0];
  const dz = bm.b[2] - bm.a[2];
  const t = THREE.MathUtils.clamp(
    ((cx - bm.a[0]) * dx + (cz - bm.a[2]) * dz) / Math.max(1e-6, dx * dx + dz * dz),
    0,
    1,
  );
  if (Math.hypot(cx - (bm.a[0] + dx * t), cz - (bm.a[2] + dz * t)) > 0.45) return false;
  const y = bm.a[1] + (bm.b[1] - bm.a[1]) * t;
  return y >= c.a[1] && y <= c.b[1] + 0.4;
}

/**
 * The load's way from a piece to the rock, as the memorial gives it: purlin to the rafter of the
 * nearest frame, rafter or beam to the columns under it, the chancel slab to its four beams, a
 * column to its footing, a footing to the ground beams that tie it (the ones in the direction the
 * load came, as a frame's thrust closes in its own ground beam). `nearZ` picks the frame.
 */
function loadPath(all: Member[], start: Piece, nearZ: number): LoadPath {
  const out: LoadPath = { members: new Map(), footings: new Map(), levels: 0, names: new Set() };
  const byName = (n: string): number => all.findIndex((m) => m.name === n);
  const frame = FRAMES.reduce(
    (best, z, i) => (Math.abs(z - nearZ) < Math.abs((FRAMES[best] ?? 0) - nearZ) ? i : best),
    0,
  );
  const queue: { p: Piece; level: number; dir: 'x' | 'z' | null }[] = [
    { p: start, level: 1, dir: null },
  ];
  for (let qi = 0; qi < queue.length; qi++) {
    const q = queue[qi];
    if (!q) continue;
    const seen = q.p.kind === 'member' ? out.members : out.footings;
    if (seen.has(q.p.i)) continue;
    seen.set(q.p.i, q.level);
    out.levels = Math.max(out.levels, q.level);
    const next = (p: Piece, dir: 'x' | 'z' | null): void => {
      queue.push({ p, level: q.level + 1, dir });
    };
    if (q.p.kind === 'footing') {
      const f = FOOTINGS[q.p.i];
      if (!f) continue;
      out.names.add(f.name);
      const ties = all
        .map((m, i) => ({ m, i }))
        .filter(({ m }) => m.name.startsWith('VB'))
        .filter(({ m }) =>
          m.beams.some((b) =>
            carries(b, { a: [f.at[0], 0, f.at[1]], b: [f.at[0], 9, f.at[1]], w: 0, d: 0 }),
          ),
        );
      const along = ties.filter(
        ({ m }) => m.beams[0] && (runsAlongX(m.beams[0]) ? 'x' : 'z') === q.dir,
      );
      for (const { i } of along.length ? along : ties) next({ kind: 'member', i }, null);
      continue;
    }
    const m = all[q.p.i];
    if (!m) continue;
    out.names.add(m.name);
    const first = m.beams[0];
    if (!first || m.name.startsWith('VB')) continue;
    if (isColumn(first)) {
      const f = FOOTINGS.findIndex((g) => g.at[0] === first.a[0] && g.at[1] === first.a[2]);
      if (f >= 0) next({ kind: 'footing', i: f }, q.dir);
      continue;
    }
    if (m.name === 'L1') {
      for (const n of ['V12', 'V13', 'V14', 'V15']) next({ kind: 'member', i: byName(n) }, null);
      continue;
    }
    if (m.name.startsWith('T')) {
      next({ kind: 'member', i: byName(`V${frame + 1}`) }, 'x');
      continue;
    }
    const dir = runsAlongX(first) ? 'x' : 'z';
    all.forEach((c, i) => {
      const cb = c.beams[0];
      if (isColumn(cb) && cb && m.beams.some((b) => carries(b, cb)))
        next({ kind: 'member', i }, dir);
    });
  }
  return out;
}

const OUTLINE_VERTEX = /* glsl */ `
attribute float aPad;
varying float vPad;
void main() {
  // The plan is ink in the air. Its subpixel lines alias into a white patch
  // when sampled again by the sea's lower resolution reflection camera.
  if (cameraPosition.y < 0.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vPad = aPad;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}`;

const OUTLINE_FRAGMENT = /* glsl */ `
varying float vPad;
uniform vec3 uColor;
uniform float uOn;
void main() {
  gl_FragColor = vec4(mix(uColor, vec3(5.0, 1.1, 0.035), step(0.999, vPad)) * uOn, 1.0);
}`;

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

/**
 * Where the church is in its making, each 0 to 1, from the scroll (see `structures` below): the
 * design (`solid` the frame in volume over its drawing, `lines` the drawing alone, `load` and
 * `loadFill` the load's way down lit and how far down it has come), the site (`obra`) and the
 * finished church (`finish`, `warm`).
 */
export interface Phase {
  solid: number;
  lines: number;
  load: number;
  loadFill: number;
  obra: number;
  finish: number;
  warm: number;
}

export interface Church {
  group: THREE.Group;
  update(o: {
    phase: Phase;
    pointer: PointerField;
    time: number;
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
    /** prefers-reduced-motion: a picked load path shows whole at once, without running down. */
    reduced: boolean;
  }): void;
  /** Lets go of what it set up outside the scene (the L key). */
  dispose(): void;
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
    /** 0 the drawing alone, 1 the frame in volume: it comes in as a stable dither, no sorting. */
    uSolid: { value: 1 },
    /** The load's way: how lit (0 to 1), how far down (in levels), the time for its pulse. */
    uLoadOn: { value: 0 },
    uLoadFill: { value: 0 },
    uTime: { value: 0 },
    /** The finished church's warm light, drawn up the concrete from the ring beams and the feet. */
    uWarm: { value: 0 },
    /** Cast: the board marks of the forms on the concrete, the shade at its feet. */
    uBoard: { value: 0 },
  };
  const ink = reveal.uInk.value.clone();
  const slate = new THREE.Color(0x8e9ba5);
  const concrete = new THREE.Color(0x76726c);
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, reveal);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vRevealWorld;\nvarying vec2 vRevealUv;\nattribute float aLoad;\nvarying float vLoad;',
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vec4 revealWp = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  revealWp = instanceMatrix * revealWp;
#endif
vRevealWorld = (modelMatrix * revealWp).xyz;
vRevealUv = uv;
vLoad = aLoad;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uLampPos, uLampDir, uInk;
uniform float uReach, uFloor, uEmerge, uSolid, uLoadOn, uLoadFill, uTime, uWarm, uBoard;
uniform vec3 uFogTint;
varying vec3 vRevealWorld;
varying vec2 vRevealUv;
varying float vLoad;`,
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > uSolid) discard;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  // Board-formed concrete: 22 cm boards along every face (across the height on the sides, along
  // the soffits), each a little lighter or darker, their seams and the grain of the wood printed
  // in it, and a shade where it meets the ground.
  vec3 fn = abs(normalize(cross(dFdx(vRevealWorld), dFdy(vRevealWorld))));
  float coord = fn.y > 0.6 ? vRevealWorld.x + vRevealWorld.z : vRevealWorld.y;
  float bb = coord / 0.22;
  float seam = 1.0 - smoothstep(0.0, 0.07, min(fract(bb), 1.0 - fract(bb)));
  float tone = 0.86 + 0.26 * fract(sin(floor(bb) * 12.9898 + floor((vRevealWorld.x + vRevealWorld.z) * 0.8) * 4.1) * 43758.5453);
  vec2 faceUV = fn.y > 0.6 ? vRevealWorld.xz : vec2(vRevealWorld.x + vRevealWorld.z, vRevealWorld.y);
  float grain = fract(sin(dot(floor(faceUV * 52.0), vec2(12.99, 78.23))) * 43758.5453);
  // Streaks left by wet boards, interrupted by small recessed tie holes.
  float runs = sin(faceUV.x * 37.0 + sin(faceUV.y * 2.8) + sin(faceUV.x * 16.0));
  vec2 tie = mod(faceUV + vec2(0.32, 0.14), vec2(0.64, 0.88)) - vec2(0.32, 0.44);
  float recess = 1.0 - smoothstep(0.012, 0.026 + fwidth(faceUV.y), length(tie));
  float print = (0.82 + 0.32 * grain + 0.07 * runs) * (1.0 - 0.56 * recess);
  float foot = exp(-max(vRevealWorld.y - ${GROUND.toFixed(2)}, 0.0) * 1.6);
  diffuseColor.rgb *= mix(1.0, tone * (1.0 - 0.32 * seam) * print * (1.0 - (0.36 + 0.32 * grain) * foot), uBoard);
}`,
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
  float up = exp(-abs(vRevealWorld.y - ${RING.toFixed(2)}) * 0.55) * 0.9
    + exp(-max(vRevealWorld.y - ${GROUND.toFixed(2)}, 0.0) * 1.4) * 0.35;
  gl_FragColor.rgb = gl_FragColor.rgb * (1.0 - 0.35 * uWarm)
    + diffuseColor.rgb * vec3(1.0, 0.5, 0.2) * up * uWarm * 0.9;
  // Cast and stripped: the concrete under a raking light, shaded where the purlins meet the frames.
  vec3 face = normalize(cross(dFdx(vRevealWorld), dFdy(vRevealWorld)));
  float rake = max(dot(face, normalize(vec3(-0.85, 0.48, 0.28))), 0.0);
  float joint = abs(mod(vRevealWorld.z - ${Z1.toFixed(1)} + 3.0, 6.0) - 3.0);
  float side = smoothstep(6.1, 6.9, abs(vRevealWorld.x));
  float belt = abs(vRevealWorld.y - ${RING.toFixed(2)} + 0.2);
  float knee = abs(vRevealWorld.y - ${KNEE.toFixed(2)});
  float occlusion = 1.0 - 0.36 * exp(-joint * 3.0) * smoothstep(9.0, 11.0, vRevealWorld.y);
  occlusion *= 1.0 - side * 0.57 * exp(-min(knee, belt) * 2.8) * exp(-joint * 1.6);
  vec3 daylight = vec3(0.55, 0.72, 0.93) * (0.49 + 1.72 * rake + 0.55 * max(face.y, 0.0));
  vec3 inside = vec3(1.0, 0.55, 0.28) * (0.48 + 0.45 * rake + up);
  gl_FragColor.rgb = mix(gl_FragColor.rgb,
    diffuseColor.rgb * mix(daylight, inside, uWarm) * occlusion, uBoard * 0.88);
  // A piece on the load's way keeps its slate, its arrises warmed by the line inside it.
  float onPath = step(0.5, vLoad) * clamp(uLoadFill - vLoad + 1.0, 0.0, 1.0) * uLoadOn;
  gl_FragColor.rgb += vec3(1.0, 0.3, 0.06) * edge * onPath * 0.5;
  gl_FragColor.rgb = mix(uFogTint, gl_FragColor.rgb, uEmerge);
}
#include <dithering_fragment>`,
      );
  };
  attachInsideOutside(mat);
  const mesh = new THREE.InstancedMesh(box.clone(), mat, beams.length);
  const beamLoad = new THREE.InstancedBufferAttribute(new Float32Array(beams.length), 1);
  mesh.geometry.setAttribute('aLoad', beamLoad);
  /** The member of every instance. */
  const memberOf = all.flatMap((mb, i) => mb.beams.map(() => i));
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
  const footLoad = new THREE.InstancedBufferAttribute(new Float32Array(FOOTINGS.length), 1);
  const padGeo = box.clone();
  padGeo.setAttribute('aLoad', footLoad);
  chamfer.setAttribute('aLoad', footLoad);
  const pads = new THREE.InstancedMesh(padGeo, mat, FOOTINGS.length);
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

  // The drawing alone, before the frame has volume: every arris of every member and footing, a
  // thin line over the rock, as the design is before anything is cast.
  const outline: number[] = [];
  // 1 on the edges of the first footing (S1, the one the drawing starts from), drawn hot.
  const padMark: number[] = [];
  const v = new THREE.Vector3();
  const addEdges = (
    geo: THREE.BufferGeometry,
    from: THREE.InstancedMesh,
    n: number,
    hot = -1,
  ): void => {
    const e = new THREE.EdgesGeometry(geo, 20).getAttribute('position');
    for (let i = 0; i < n; i++) {
      from.getMatrixAt(i, m);
      for (let j = 0; j < e.count; j++) {
        v.fromBufferAttribute(e, j).applyMatrix4(m);
        outline.push(v.x, v.y, v.z);
        padMark.push(i === hot ? 1 : 0);
      }
    }
  };
  const s1 = FOOTINGS.findIndex((f) => f.name === 'S1');
  addEdges(box, mesh, beams.length);
  addEdges(box, pads, FOOTINGS.length, s1);
  addEdges(chamfer, tops, FOOTINGS.length, s1);
  const og = new THREE.BufferGeometry();
  og.setAttribute('position', new THREE.Float32BufferAttribute(outline, 3));
  og.setAttribute('aPad', new THREE.Float32BufferAttribute(padMark, 1));
  const outlineUniforms = {
    uColor: { value: new THREE.Color(0.34, 0.52, 0.73) },
    uOn: { value: 0 },
  };
  const drawing = new THREE.LineSegments(
    og,
    new THREE.ShaderMaterial({
      vertexShader: OUTLINE_VERTEX,
      fragmentShader: OUTLINE_FRAGMENT,
      uniforms: outlineUniforms,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  drawing.frustumCulled = false;
  group.add(drawing);

  // The load's way itself: a thin line of light down the axis of every piece on it, seen through
  // the concrete, from where the load starts to the rock, growing down each piece in turn and
  // pulsing as it goes (bright enough to bloom).
  const axes3: { a: THREE.Vector3; b: THREE.Vector3 }[] = beams.map((bm) => ({
    a: new THREE.Vector3(...bm.a),
    b: new THREE.Vector3(...bm.b),
  }));
  for (const f of FOOTINGS)
    axes3.push({
      a: new THREE.Vector3(f.at[0], ROCK, f.at[1]),
      b: new THREE.Vector3(f.at[0], ROCK + H0 + H1 + 0.02, f.at[1]),
    });
  const lineGeo = new THREE.PlaneGeometry();
  const lineLoad = new THREE.InstancedBufferAttribute(new Float32Array(axes3.length), 1);
  lineGeo.setAttribute('aLoad', lineLoad);
  const lineMat = createLoadMaterial(reveal);
  const loadLine = new THREE.InstancedMesh(lineGeo, lineMat, axes3.length);
  axes3.forEach(({ a: p0, b: p1 }, i) => {
    dir.subVectors(p1, p0);
    const len = dir.length();
    q.setFromUnitVectors(Y, dir.normalize());
    m.compose(mid.addVectors(p0, p1).multiplyScalar(0.5), q, sc.set(1, len, 1));
    loadLine.setMatrixAt(i, m);
  });
  loadLine.frustumCulled = false;
  loadLine.renderOrder = 6;
  group.add(loadLine);

  // The load's way: by default from the ridge purlin of the middle frame; under the pointer (or
  // a finger), from whatever piece it is on, held a moment after it leaves.
  const raycaster = new THREE.Raycaster();
  const hits: THREE.Intersection[] = [];
  const DEFAULT: Piece = { kind: 'member', i: all.findIndex((mb) => mb.name === 'T3') };
  const DEFAULT_Z = FRAMES[3] ?? -70;
  // From the keyboard (L, stages/load-keys.ts): the rafter of the same frame, the chancel arch
  // beam, then back to the ridge purlin, each from its own frame.
  const piece = (name: string): Piece => ({
    kind: 'member',
    i: all.findIndex((mb) => mb.name === name),
  });
  const KEYED: readonly { p: Piece; z: number }[] = [
    { p: piece('V4'), z: DEFAULT_Z },
    { p: piece('V12'), z: Z6 },
    { p: DEFAULT, z: DEFAULT_Z },
  ];
  const keys = createLoadKeys(KEYED.length);
  let keyShown = -1;
  let pathKey = '';
  let path: LoadPath | null = null;
  let picked: { p: Piece; z: number } | null = null;
  let pickedUntil = 0;
  let pickedFill = 0;
  let loadOn = 0;
  const show = (p: Piece, z: number): void => {
    const frameNear =
      p.kind === 'member' && all[p.i]?.name.startsWith('T') ? Math.round((Z1 - z) / 6) : 0;
    const key = `${p.kind}${p.i}:${frameNear}`;
    if (key === pathKey) return;
    pathKey = key;
    path = loadPath(all, p, z);
    const lp = path;
    memberOf.forEach((mi, j) => {
      beamLoad.setX(j, lp.members.get(mi) ?? 0);
    });
    FOOTINGS.forEach((_, j) => {
      footLoad.setX(j, lp.footings.get(j) ?? 0);
    });
    memberOf.forEach((mi, j) => {
      lineLoad.setX(j, lp.members.get(mi) ?? 0);
    });
    FOOTINGS.forEach((_, j) => {
      lineLoad.setX(beams.length + j, lp.footings.get(j) ?? 0);
    });
    beamLoad.needsUpdate = true;
    footLoad.needsUpdate = true;
    lineLoad.needsUpdate = true;
    pickedFill = 0;
  };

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
    /** The piece it names ('' for bubbles and dimensions). */
    name: string;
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
    tags.push({ sprite, at: sprite.position, px, shown: 0, name: bubble ? '' : name });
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
    dispose() {
      keys.dispose();
    },
    update({
      phase,
      pointer,
      time,
      lampPos,
      lampDir,
      camera,
      presence,
      dt,
      emerge,
      fogColor,
      ghost,
      reduced,
    }) {
      viewer = camera;
      // The pointer (a finger on a phone) picks a piece while the frame is there to be read.
      const canPick = presence > 0.3 && phase.solid > 0.6 && phase.finish < 0.4;
      if (canPick && pointer.active > 0.15) {
        raycaster.ray.copy(pointer.ray);
        hits.length = 0;
        raycaster.intersectObjects([mesh, pads, tops], false, hits);
        const h = hits[0];
        if (h && h.instanceId !== undefined) {
          const p: Piece =
            h.object === mesh
              ? { kind: 'member', i: memberOf[h.instanceId] ?? 0 }
              : { kind: 'footing', i: h.instanceId };
          picked = { p, z: h.point.z };
          keys.clear();
          keyShown = -1;
          pickedUntil = time + (camera.aspect < 1 ? 2.6 : 1.2);
        }
      }
      keys.active = canPick;
      const keyed = KEYED[keys.choice];
      if (keyed && keys.choice !== keyShown) {
        // Held while the frame can be read, until the next press or a pick by the pointer.
        picked = keyed;
        pickedUntil = Infinity;
        keyShown = keys.choice;
      }
      if (!keyed) keyShown = -1;
      if (picked && (time > pickedUntil || !canPick)) picked = null;
      if (picked) show(picked.p, picked.z);
      else show(DEFAULT, DEFAULT_Z);
      const levels = path?.levels ?? 1;
      pickedFill = reduced ? levels + 1 : Math.min(levels + 1, pickedFill + dt * 3.2);
      loadOn += ((picked ? 1 : phase.load) - loadOn) * Math.min(1, dt * 6);
      reveal.uLoadOn.value = loadOn * (1 - phase.finish);
      reveal.uLoadFill.value = picked ? pickedFill : phase.loadFill * (levels + 0.2);
      reveal.uTime.value = time;
      loadLine.visible = reveal.uLoadOn.value > 0.01;
      reveal.uBoard.value = phase.obra;
      reveal.uSolid.value = phase.solid;
      reveal.uWarm.value = phase.warm;
      outlineUniforms.uOn.value = phase.lines * emerge;
      drawing.visible = outlineUniforms.uOn.value > 0.003;
      // Cast and stripped: the drawing's slate turns to concrete, and its ink goes.
      mat.color.copy(slate).lerp(concrete, phase.obra);
      reveal.uInk.value.copy(ink).multiplyScalar(1 - phase.obra * 0.85);
      const reading = 1 - phase.finish;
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
      lineUniforms.uOn.value = presence * reading;
      reveal.uLampPos.value.copy(lampPos);
      reveal.uLampDir.value.copy(lampDir);
      // Inside the stage the frame is dim where the lamp is not; seen from the sea, it is whole.
      reveal.uFloor.value = 1 - 0.8 * presence * (1 - phase.obra);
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
        // The tags of the load's way first, wherever the lamp is.
        const onPath = loadOn > 0.3 && t.name !== '' && !!path?.names.has(t.name);
        if (presence > 0.05 && reading > 0.05 && (onPath || (reach && cam < 26)) && clear(t.at))
          order.push({ t, d: onPath ? -1 / Math.max(cam, 0.1) : d });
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
        sm.opacity = presence * reading * t.shown;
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
const ramp = (a: number, b: number, x: number): number =>
  THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);

/**
 * The church's making along his way, from the door (knot `door`, d) as he flies through it: the
 * drawing alone from the sea to the door; the frame in volume at the door, and the load's way lit
 * from the ridge down to the rock as he enters; then the site (stripped frame, block walls rising,
 * scaffolding, the roof going on from the back) through the nave's first stop; finished, warm and
 * furnished halfway down the nave, before the second stop's words about what every beam could carry.
 */
function phaseAt(
  k: number,
  d: number,
): Phase & {
  walls: number;
  scaffold: number;
  roof: number;
  site: number;
  furnish: number;
} {
  const x = k - d;
  return {
    solid: smooth(-0.25, 0.15, x),
    lines: 1 - smooth(0.03, 0.35, x),
    load: smooth(0.0, 0.2, x) * (1 - smooth(0.69, 0.85, x)),
    loadFill: smooth(0.02, 0.39, x),
    obra: smooth(0.55, 0.85, x),
    walls: ramp(0.74, 1.25, x),
    scaffold: smooth(0.74, 0.84, x) * (1 - smooth(1.2, 1.4, x)),
    site: smooth(0.72, 0.83, x) * (1 - smooth(1.15, 1.35, x)),
    roof: ramp(0.74, 1.27, x),
    finish: smooth(1.3, 1.55, x),
    furnish: smooth(1.35, 1.6, x),
    warm: smooth(1.4, 1.7, x),
  };
}

/** The middle of the church on its rock, and how far from it the camera may be to draw it (m). */
const CENTRE = new THREE.Vector3(0, ROCK, (Z1 + Z7) / 2);
const FAR = 220;

export const structures: StageModule = {
  id: 'structures',
  owner: 'opus',
  create(ctx) {
    const church = createChurch();
    const build = createBuild();
    const group = new THREE.Group();
    group.add(church.group, build.group);
    const kDoor = knotIndex('door');
    const { island, uniforms: rockUniforms } = createRock();
    const islandMat = island.material;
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
      dispose() {
        church.dispose();
      },
      update(f) {
        const presence =
          smooth(from - 0.5, from + 0.6, f.k) * (1 - smooth(to - 0.6, to + 0.4, f.k));
        // The frame stays in sight from the sea (it is the first thing he flies to) and from
        // the photograph; the drawing only near it.
        const emerge = smooth(kAppear, kClear, f.k) * (1 - smooth(kGone, kHome, f.k));
        // Not drawn from far away either: through the middle third (the bridge, the weave, the
        // black hole) it is hundreds of metres behind the camera, and it is never in frame from
        // further than about 70 m.
        group.visible =
          emerge > 0.01 &&
          (f.camera.position.y < 80 || f.mood.water > 0.5) &&
          f.camera.position.distanceTo(CENTRE) < FAR;
        // The island leaves with the church as he goes out through the apse: seen from the bay
        // it read as a flat red-brown patch on the water (Elias's iPhone, Doors; Opus, 20/12).
        const islandOn = emerge * (1 - smooth(to - 0.6, to - 0.1, f.k));
        rockUniforms.uOpacity.value = islandOn;
        rockUniforms.uTrace.value = 1 - smooth(kDoor - 0.2, kDoor + 0.12, f.k);
        rockUniforms.uFogColor.value.copy(f.fogColor);
        rockUniforms.uFogDensity.value = f.fog;
        island.visible = islandOn > 0.005;
        ghost.at.copy(f.k < (kNave + kNave2) / 2 ? firstGhost : secondGhost);
        // No shadow: Elias read the two as defects in the church (20/12). The silhouette is no
        // longer made at the gate (core/app.ts), so nothing is drawn here.
        ghost.opacity = smooth(kNave + 0.08, kNave + 0.35, f.k);
        ghost.time = f.time;
        islandMat.depthWrite = islandOn > 0.98;
        const phase = phaseAt(f.k, kDoor);
        build.update({
          walls: phase.walls,
          scaffold: phase.scaffold,
          roof: phase.roof,
          site: phase.site,
          finish: phase.finish,
          furnish: phase.furnish,
          warm: phase.warm,
          time: f.time,
          fog: f.fog,
          fogColor: f.fogColor,
        });
        church.update({
          phase,
          pointer: f.pointer,
          time: f.time,
          lampPos: f.lampPos,
          lampDir: f.lampDir,
          camera: f.camera,
          presence,
          dt: f.dt,
          emerge,
          fogColor: f.fogColor,
          ghost,
          reduced: ctx.reduced,
        });
      },
    };
  },
};
