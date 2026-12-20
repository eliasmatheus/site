/**
 * The frame of a church still being built, on the plateau over the bay: concrete columns, beams
 * and roof trusses, a bell tower, an open apse. Everything is a beam between two points, drawn as
 * one instanced box. Under it, the drawing it came from: the column grid in dash-dot lines with
 * its bubbles, the bay dimensions, and a tag on every member (name and section, in cm). His lamp
 * is what reveals it: the frame falls back to a dim silhouette outside its reach, the edges of
 * what it touches draw themselves, and the tags come up where it points, readable at any size.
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
  /** Width and depth of the section, metres. */
  w: number;
  d: number;
}

const GROUND = 1;
const TOP = 12;
const RIDGE = 18;
const HALF = 7;
/** Shifted forward (+68 m) so the church sits directly after the opening circle, before the bay. */
const Z_SHIFT = 68;
const FRAMES = [-120, -126, -132, -138, -144, -150].map((z) => z + Z_SHIFT);

function frame(): Beam[] {
  const beams: Beam[] = [];
  const col = (x: number, z: number, top = TOP, s = 0.4): void => {
    beams.push({ a: [x, GROUND, z], b: [x, top, z], w: s, d: s });
  };
  for (const z of FRAMES) {
    col(-HALF, z);
    col(HALF, z);
    // Tie beam, rafters, king post, struts.
    beams.push({ a: [-HALF, TOP, z], b: [HALF, TOP, z], w: 0.28, d: 0.55 });
    beams.push({ a: [-HALF - 0.4, TOP - 0.2, z], b: [0, RIDGE, z], w: 0.26, d: 0.42 });
    beams.push({ a: [HALF + 0.4, TOP - 0.2, z], b: [0, RIDGE, z], w: 0.26, d: 0.42 });
    beams.push({ a: [0, TOP, z], b: [0, RIDGE, z], w: 0.22, d: 0.22 });
    beams.push({ a: [0, TOP + 0.4, z], b: [-3.5, 15, z], w: 0.18, d: 0.18 });
    beams.push({ a: [0, TOP + 0.4, z], b: [3.5, 15, z], w: 0.18, d: 0.18 });
    // The gallery beams at mid height.
    beams.push({ a: [-HALF, 6.5, z], b: [-HALF + 2.6, 6.5, z], w: 0.24, d: 0.4 });
    beams.push({ a: [HALF, 6.5, z], b: [HALF - 2.6, 6.5, z], w: 0.24, d: 0.4 });
  }
  const z0 = FRAMES[0] ?? -120;
  const z1 = FRAMES[FRAMES.length - 1] ?? -150;
  // Along the nave: eaves, gallery, ridge, purlins.
  for (const x of [-HALF, HALF]) {
    beams.push({ a: [x, TOP, z0], b: [x, TOP, z1], w: 0.3, d: 0.6 });
    beams.push({ a: [x, 6.5, z0], b: [x, 6.5, z1], w: 0.26, d: 0.45 });
  }
  beams.push({ a: [0, RIDGE, z0], b: [0, RIDGE, z1], w: 0.24, d: 0.36 });
  for (const x of [-3.5, 3.5]) beams.push({ a: [x, 15, z0], b: [x, 15, z1], w: 0.18, d: 0.26 });
  // The door in the facade.
  for (const x of [-2.2, 2.2]) beams.push({ a: [x, GROUND, z0], b: [x, 6, z0], w: 0.34, d: 0.34 });
  beams.push({ a: [-2.4, 6, z0], b: [2.4, 6, z0], w: 0.3, d: 0.5 });
  // The apse: columns on a half circle behind the last frame, a ring beam on top, open sky.
  const cz = z1;
  let prev: P | null = null;
  for (let i = 0; i <= 8; i++) {
    const t = Math.PI * (i / 8);
    const x = Math.cos(t) * HALF;
    const z = cz - Math.sin(t) * HALF * 1.15;
    if (i > 0 && i < 8) col(x, z, TOP - 1, 0.36);
    const p: P = [x, TOP - 1, z];
    if (prev) beams.push({ a: prev, b: p, w: 0.26, d: 0.5 });
    prev = p;
  }
  // The bell tower, at the left of the facade.
  const [x0, x1] = [-13.5, -9];
  const [z0t, z1t] = [-124.5 + Z_SHIFT, -120 + Z_SHIFT];
  const tx = [x0, x1];
  const tz = [z0t, z1t];
  const H = 31;
  for (const x of tx) for (const z of tz) col(x, z, H, 0.46);
  for (let y = 5.5; y <= H; y += 5) {
    beams.push({ a: [x0, y, z0t], b: [x1, y, z0t], w: 0.24, d: 0.42 });
    beams.push({ a: [x0, y, z1t], b: [x1, y, z1t], w: 0.24, d: 0.42 });
    beams.push({ a: [x0, y, z0t], b: [x0, y, z1t], w: 0.24, d: 0.42 });
    beams.push({ a: [x1, y, z0t], b: [x1, y, z1t], w: 0.24, d: 0.42 });
  }
  // Its spire, four rafters to a point.
  const apex: P = [(x0 + x1) / 2, H + 7, (z0t + z1t) / 2];
  for (const x of tx) for (const z of tz) beams.push({ a: [x, H, z], b: apex, w: 0.2, d: 0.2 });
  return beams;
}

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
 * The joint where the beam meets the column, the one his lamp climbs to in the nave: a column of
 * 40 by 40 cm, the tie beam (V 28×55) going one way and the eaves beam (30×60) the other, as at the
 * corner of every frame of the church, and what makes it this joint and no other: a haunch under
 * the tie beam and a steel plate with four bolts on its face. A piece to recognise later, under the
 * product he rebuilt (stages/rebuild.ts, Neon).
 *
 * Origin at the node, on the column's axis, at the top of the tie beam; the column goes down (-Y),
 * the tie beam along +X, the eaves beam along -Z, `reach` metres each; the plate faces +Z. Pass a
 * material for the concrete, or it makes the church's. `members: false` leaves out the column and
 * the beams, for a frame that already has them (the church).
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
  const box = new THREE.BoxGeometry(1, 1, 1);
  const part = (name: string, size: P, at: P, mat = material, turn = 0): THREE.Mesh => {
    const m = new THREE.Mesh(box, mat);
    m.name = name;
    m.scale.set(...size);
    m.position.set(...at);
    m.rotation.z = turn;
    group.add(m);
    return m;
  };
  if (members) {
    part('column', [0.4, reach, 0.4], [0, -reach / 2, 0]);
    part('tie beam', [reach, 0.55, 0.28], [reach / 2, -0.275, 0]);
    part('eaves beam', [0.3, 0.6, reach], [0, -0.3, -reach / 2]);
  }
  // The haunch: from the column's face, 1.3 m down, to the underside of the beam, 1.2 m out.
  const a = new THREE.Vector2(0.2, -1.35);
  const b = new THREE.Vector2(1.2, -0.55);
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const run = b.clone().sub(a);
  part('haunch', [run.length(), 0.22, 0.24], [mid.x, mid.y, 0], material, Math.atan2(run.y, run.x));
  // The plate and its bolts, on the face that looks down the nave.
  const steel = new THREE.MeshStandardMaterial({
    color: 0x46525e,
    roughness: 0.42,
    metalness: 0.6,
  });
  part('plate', [0.95, 0.95, 0.02], [0.55, -0.75, 0.16], steel);
  const bolt = new THREE.CylinderGeometry(0.035, 0.035, 0.05, 10).rotateX(Math.PI / 2);
  for (const [x, y] of [
    [0.25, -0.45],
    [0.85, -0.45],
    [0.25, -1.05],
    [0.6, -0.75],
  ] as const) {
    const m = new THREE.Mesh(bolt, steel);
    m.name = 'bolt';
    m.position.set(x, y, 0.18);
    group.add(m);
  }
  return group;
}

/** The joints his lamp climbs to (world): the first pass (frame at z -76), the second (-82). */
export const JOINT_FIRST = new THREE.Vector3(-HALF, TOP + 0.275, FRAMES[4] ?? -76);
export const JOINT_SECOND = new THREE.Vector3(-HALF, TOP + 0.275, FRAMES[5] ?? -82);

/** His shadow from the first pass (core/shadow.ts), handed over once the suit has loaded. */
let shadowMap: THREE.Texture | null = null;
let onShadow: ((map: THREE.Texture) => void) | null = null;
export function engraveShadow(map: THREE.Texture): void {
  shadowMap = map;
  onShadow?.(map);
}

/** The beam he passes the second time: the last tie beam, the same section as the first (V 28×55). */
const SHADOW_Z = FRAMES[FRAMES.length - 1] ?? -150;

export function createChurch(): Church {
  const group = new THREE.Group();
  const beams = frame();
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

  // Rebar left sticking out of the apse columns: the work is not finished.
  const rebar: number[] = [];
  for (let i = 1; i < 8; i++) {
    const t = Math.PI * (i / 8);
    const x = Math.cos(t) * HALF;
    const z = (FRAMES[FRAMES.length - 1] ?? -82) - Math.sin(t) * HALF * 1.15;
    for (const [dx, dz] of [
      [-0.12, -0.12],
      [0.12, -0.12],
      [-0.12, 0.12],
      [0.12, 0.12],
    ] as const) {
      rebar.push(x + dx, TOP - 0.75, z + dz, x + dx * 1.4, TOP + 0.6 + (i % 3) * 0.2, z + dz * 1.4);
    }
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(rebar, 3));
  group.add(
    new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0x494856, fog: true })),
  );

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
  const gy = GROUND + 0.03;
  for (const x of [-HALF, HALF]) seg([x, gy, -112 + Z_SHIFT], [x, gy, -164 + Z_SHIFT]);
  for (const z of FRAMES) seg([-HALF - 6, gy, z], [HALF + 6, gy, z]);
  // A section line up each column face towards the camera's side, and along the tie beams.
  for (const z of FRAMES) {
    seg([-HALF + 0.3, GROUND, z + 0.3], [-HALF + 0.3, TOP, z + 0.3]);
    seg([HALF - 0.3, GROUND, z + 0.3], [HALF - 0.3, TOP, z + 0.3]);
    seg([-HALF, TOP - 0.45, z + 0.3], [HALF, TOP - 0.45, z + 0.3]);
  }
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

  // The bay dimensions: a dimension line under each eave, ticks at the frames.
  const dims: number[] = [];
  const dimDist: number[] = [];
  for (const x of [-HALF + 0.6, HALF - 0.6]) {
    const y = TOP - 1.2;
    const z0 = FRAMES[0] ?? -120;
    const z1 = FRAMES[FRAMES.length - 1] ?? -150;
    dims.push(x, y, z0, x, y, z1);
    dimDist.push(0, 0.5);
    for (const z of FRAMES) {
      dims.push(x, y - 0.25, z + 0.25, x, y + 0.25, z - 0.25);
      dimDist.push(0, 0.5);
    }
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
    const gap = size ? ctx.measureText('  ').width : 0;
    const wName = ctx.measureText(name).width;
    const wSize = size ? ctx.measureText(size).width : 0;
    const padX = 18;
    c.width = Math.ceil(bubble ? fs * 1.7 : wName + gap + wSize + padX * 2 + 8);
    c.height = Math.ceil(bubble ? fs * 1.7 : fs * 1.6);
    ctx.font = `600 ${fs}px ${font}`;
    ctx.textBaseline = 'middle';
    if (bubble) {
      ctx.strokeStyle = '#e7f6ff';
      ctx.lineWidth = 4;
      ctx.fillStyle = 'rgba(5, 12, 20, 0.7)';
      ctx.beginPath();
      ctx.arc(c.width / 2, c.height / 2, c.width / 2 - 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e7f6ff';
      ctx.textAlign = 'center';
      ctx.fillText(name, c.width / 2, c.height / 2 + 2);
    } else {
      // A dark plate with a hairline border and a notch pointing at the member.
      const r = 10;
      ctx.fillStyle = 'rgba(5, 12, 20, 0.78)';
      ctx.strokeStyle = 'rgba(231, 246, 255, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(8, 3, c.width - 11, c.height - 6, r);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff9b6b';
      ctx.fillRect(0, c.height / 2 - 3, 12, 6);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffb08a';
      ctx.fillText(name, 8 + padX, c.height / 2 + 2);
      ctx.fillStyle = '#e7f6ff';
      ctx.fillText(size, 8 + padX + wName + gap, c.height / 2 + 2);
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
    // Anchored at its notch (the left middle), so it points at the member.
    if (!bubble) sprite.center.set(0, 0.5);
    sprite.position.set(...at);
    sprite.renderOrder = 8;
    sprite.userData['aspect'] = c.width / c.height;
    group.add(sprite);
    tags.push({ sprite, at: sprite.position, px, shown: 0 });
  };
  const build = (): void => {
    FRAMES.forEach((z, i) => {
      const n = i + 1;
      // Bubbles of the column grid, on the ground beyond the right row.
      tag(String(n), '', [HALF + 7, GROUND + 0.6, z], [24, 20], true);
      // Columns, both rows, at his height.
      tag(`P${2 * n - 1}`, '40×40', [-HALF + 0.3, 8.3, z + 0.3], [19, 16]);
      tag(`P${2 * n}`, '40×40', [HALF - 0.3, 8.3, z + 0.3], [19, 16]);
      // Tie beam, from below.
      tag(`V${n}`, '28×55', [-1.6, TOP - 0.45, z], [19, 16]);
      // Rafter and gallery beam on alternate sides.
      if (n % 2) tag(`T${n}`, '26×42', [2.2, 14.2, z], [18, 15]);
      else tag(`V${10 + n}`, '24×40', [-HALF + 1.4, 6.2, z], [18, 15]);
    });
    tag('A', '', [-HALF, GROUND + 0.6, -111 + Z_SHIFT], [24, 20], true);
    tag('B', '', [HALF, GROUND + 0.6, -111 + Z_SHIFT], [24, 20], true);
    tag('V20', '30×60', [-HALF + 0.4, TOP - 0.6, -129 + Z_SHIFT], [19, 16]);
    tag('V21', '30×60', [HALF - 0.4, TOP - 0.6, -141 + Z_SHIFT], [19, 16]);
    // Bay dimensions, centre of each bay, under the eaves.
    for (let i = 0; i < FRAMES.length - 1; i++) {
      const z = ((FRAMES[i] ?? 0) + (FRAMES[i + 1] ?? 0)) / 2;
      tag('L', '6.00', [-HALF + 0.6, TOP - 1.7, z], [17, 14]);
    }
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
  // The two joints his lamp climbs to, made recognisable: the haunch, the plate and its bolts.
  for (const at of [JOINT_FIRST, JOINT_SECOND]) {
    const joint = createJoint(mat, 3, { members: false });
    joint.position.copy(at);
    group.add(joint);
  }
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
    // The island it stands on: a low, wide slab of dark stone just above the water.
    const island = new THREE.Mesh(
      new THREE.CylinderGeometry(26, 30, 1.2, 64, 1),
      new THREE.MeshStandardMaterial({ color: 0x111e29, roughness: 1, transparent: true }),
    );
    const islandMat = island.material;
    island.position.set(0, 0.4, -70);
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
