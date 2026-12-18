/**
 * The frame of a church still being built, on the plateau over the bay: concrete columns, beams
 * and roof trusses, a bell tower, an open apse. Everything is a beam between two points, drawn as
 * one instanced box. Under it, the drawing it came from: the column grid in dash-dot lines with
 * its bubbles, and a few member labels, which only show where his lamp reaches.
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { knotIndex } from '../core/journey';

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
const FRAMES = [-120, -126, -132, -138, -144, -150];

function frame(): Beam[] {
  const beams: Beam[] = [];
  const col = (x: number, z: number, top = TOP, s = 0.42): void => {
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
  const [z0t, z1t] = [-124.5, -120];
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
  update(lampPos: THREE.Vector3, presence: number): void;
}

export function createChurch(): Church {
  const group = new THREE.Group();
  const beams = frame();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshStandardMaterial({ color: 0x8e9ba5, roughness: 0.82, metalness: 0 });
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
    const z = -150 - Math.sin(t) * HALF * 1.15;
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
  for (const x of [-HALF, HALF]) seg([x, gy, -112], [x, gy, -164]);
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

  // Labels: the grid bubbles and a few members, as a draughtsman would letter them.
  const labels: { sprite: THREE.Sprite; at: THREE.Vector3 }[] = [];
  const label = (text: string, at: P, size: number, bubble = false): void => {
    const c = document.createElement('canvas');
    const font = 'JetBrains Mono Variable, ui-monospace, monospace';
    const px = 44;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.font = `500 ${px}px ${font}`;
    const w = bubble ? px * 1.7 : Math.ceil(ctx.measureText(text).width) + 16;
    c.width = Math.ceil(w);
    c.height = bubble ? Math.ceil(px * 1.7) : Math.ceil(px * 1.4);
    ctx.font = `500 ${px}px ${font}`;
    ctx.fillStyle = '#e7f6ff';
    ctx.strokeStyle = '#e7f6ff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (bubble) {
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(c.width / 2, c.height / 2, c.width / 2 - 3, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillText(text, c.width / 2, c.height / 2 + 2);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sm = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0,
      fog: false,
    });
    const sprite = new THREE.Sprite(sm);
    sprite.scale.set((size * c.width) / c.height, size, 1);
    sprite.position.set(...at);
    group.add(sprite);
    labels.push({ sprite, at: sprite.position });
  };
  const build = (): void => {
    FRAMES.forEach((z, i) => label(String(i + 1), [HALF + 7, GROUND + 0.6, z], 1.1, true));
    label('A', [-HALF, GROUND + 0.6, -111], 1.1, true);
    label('B', [HALF, GROUND + 0.6, -111], 1.1, true);
    label('P4  40×40', [-HALF + 1.3, 4.2, -138 + 0.6], 0.22);
    label('P5  40×40', [HALF - 1.3, 4.2, -144 + 0.6], 0.22);
    label('V12  30×60', [-3, TOP - 0.9, -132 + 0.6], 0.22);
    label('T3  L = 14.00', [2.8, TOP - 0.9, -126 + 0.6], 0.22);
    label('V7  28×55', [3.2, TOP - 0.9, -144 + 0.6], 0.22);
  };
  // The labels wait for the drawing font.
  if (document.fonts?.load) {
    void document.fonts.load('500 44px "JetBrains Mono Variable"').then(build).catch(build);
  } else build();

  return {
    group,
    update(lampPos, presence) {
      lineUniforms.uLampPos.value.copy(lampPos);
      lineUniforms.uOn.value = presence;
      for (const l of labels) {
        const d = l.at.distanceTo(lampPos);
        l.sprite.material.opacity = presence * (1 - THREE.MathUtils.smoothstep(d, 6, 15)) * 0.9;
      }
      group.visible = presence > 0.001 || lampPos.y < 70;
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
      new THREE.CylinderGeometry(34, 38, 1.2, 64, 1),
      new THREE.MeshStandardMaterial({ color: 0x24282d, roughness: 0.9 }),
    );
    island.position.set(0, 0.4, -140);
    island.scale.set(1, 1, 1.35);
    group.add(island);
    const from = knotIndex('shore');
    const to = knotIndex('roof');
    return {
      group,
      update(f) {
        const presence =
          smooth(from - 0.5, from + 0.6, f.k) * (1 - smooth(to - 0.6, to + 0.4, f.k));
        // The frame stays in sight from the sea (it is the first thing he flies to) and from
        // the photograph; the drawing only near it.
        group.visible = f.camera.position.y < 80 || f.mood.water > 0.5;
        church.update(f.lampPos, presence);
      },
    };
  },
};
