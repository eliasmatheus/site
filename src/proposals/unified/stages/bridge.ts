/**
 * The footbridge of the first job (1 March 2021): one deck between two shores, an arch over its
 * main span on the east edge, copper hangers from the arch down to the deck's edge girder (below
 * the handrail), glass parapets with small warm lamps, and people walking across, each in a walk
 * of their own. Under the walking surface, the cross beams that carry it: the product rebuilt
 * while people used it (stages/rebuild.ts drives the swap and the load's way).
 *
 * Everything is built from the one description in flight/route.ts (BRIDGE, bridgeX, archY), so
 * the route, the camera and this geometry agree on where the bridge is.
 *
 * Owner: Opus (terço do meio, código).
 */
import * as THREE from 'three';
import { archY, BRIDGE, bridgeX } from '../flight/route';

const Y = new THREE.Vector3(0, 1, 0);

/** The arch leans out a little as it rises, from the east edge of the deck. */
export const ARCH_EDGE = BRIDGE.width / 2 + 0.45;
export function archX(z: number): number {
  const y = archY(z);
  return bridgeX(z) + ARCH_EDGE + (y === null ? 0 : (y - BRIDGE.deckY) * 0.045);
}

/** Point on the deck: `r` metres to the right of the axis (east), at height `y`, at `z`. */
export function deckPoint(
  r: number,
  y: number,
  z: number,
  out = new THREE.Vector3(),
): THREE.Vector3 {
  const dx = (bridgeX(z - 0.5) - bridgeX(z + 0.5)) / 1;
  // Forward is (dx, 0, -1) normalised; right is forward × up = (1, 0, dx) normalised.
  const n = Math.hypot(1, dx);
  return out.set(bridgeX(z) + r / n, y, z + (r * dx) / n);
}

/** z of every hanger (and of the cross beam it holds), across the arch's span. */
export const HANGER_STEP = 4;
export const HANGERS: readonly number[] = (() => {
  const out: number[] = [];
  for (let z = BRIDGE.archNear - HANGER_STEP; z > BRIDGE.archFar + 1; z -= HANGER_STEP) out.push(z);
  return out;
})();

/** z of every pier, on both approaches (the arch's own springings are piers too). */
export const PIERS: readonly number[] = [
  BRIDGE.zNear,
  -337,
  BRIDGE.archNear,
  BRIDGE.archFar,
  -500,
  -522,
  -544,
  BRIDGE.zFar,
];

/** Cross beams, every 2.5 m from end to end. */
export const BEAM_STEP = 2.5;
export const BEAMS: readonly number[] = (() => {
  const out: number[] = [];
  for (let z = BRIDGE.zNear - 1.25; z > BRIDGE.zFar + 1; z -= BEAM_STEP) out.push(z);
  return out;
})();

/**
 * A profile swept along the deck: `profile` is a list of (right, up) pairs; each consecutive
 * pair is one strip from `zFrom` to `zTo`. `up` is relative to the deck's walking surface.
 */
function sweep(
  profile: readonly (readonly [number, number])[],
  closed: boolean,
  step = 2,
): THREE.BufferGeometry {
  const zs: number[] = [];
  for (let z = BRIDGE.zNear; z > BRIDGE.zFar; z -= step) zs.push(z);
  zs.push(BRIDGE.zFar);
  const pos: number[] = [];
  const idx: number[] = [];
  const p = new THREE.Vector3();
  const segs = closed ? profile.length : profile.length - 1;
  for (let s = 0; s < segs; s++) {
    const a = profile[s];
    const b = profile[(s + 1) % profile.length];
    if (!a || !b) continue;
    const base = pos.length / 3;
    for (const z of zs) {
      deckPoint(a[0], BRIDGE.deckY + a[1], z, p);
      pos.push(p.x, p.y, p.z);
      deckPoint(b[0], BRIDGE.deckY + b[1], z, p);
      pos.push(p.x, p.y, p.z);
    }
    for (let i = 0; i < zs.length - 1; i++) {
      const v = base + i * 2;
      idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Seeded random, the same every visit. */
function rng(seed: number): () => number {
  let r = seed;
  return () => {
    r = (r * 16807) % 2147483647;
    return (r - 1) / 2147483646;
  };
}

/** A shore or a far hill: a flattened, roughened ellipsoid half sunk in the sea. */
function hill(
  centre: readonly [number, number, number],
  radii: readonly [number, number, number],
  seed: number,
  mat: THREE.Material,
): THREE.Mesh {
  const g = new THREE.SphereGeometry(1, 56, 22, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = g.attributes['position'] as THREE.BufferAttribute;
  const r = rng(seed);
  const ph = [r() * 6, r() * 6, r() * 6, r() * 6];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const a = Math.atan2(z, x);
    // A ragged coast and a rolling crest, more at the waterline than at the top.
    const coast =
      1 +
      0.14 * Math.sin(a * 3 + (ph[0] ?? 0)) +
      0.08 * Math.sin(a * 7 + (ph[1] ?? 0)) +
      0.04 * Math.sin(a * 17 + (ph[2] ?? 0));
    const crest = 1 + 0.3 * Math.sin(a * 3 + (ph[3] ?? 0)) * y * (1 - y);
    p.setXYZ(i, x * coast, y * crest, z * coast);
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.position.set(...centre);
  m.scale.set(...radii);
  return m;
}

export interface Walker {
  z0: number;
  lane: number;
  dir: 1 | -1;
  speed: number;
  phase: number;
  height: number;
}

export interface BridgeWorld {
  group: THREE.Group;
  /** The walking surface (it turns to glass in Inside / Outside). */
  surface: THREE.MeshStandardMaterial;
  /** Structural steel, the arch and the edge girders. */
  steel: THREE.MeshStandardMaterial;
  /**
   * The swap of the cross beams under the walkers: every beam before `front` (a fractional index
   * into BEAMS) is new, the one at it is being changed (the new one slides in under it and takes
   * the load, then the old one is let down and away), the ones after are still the old ones.
   */
  swap(front: number, span?: number): void;
  /** Where each person is now (world), for the first pulse of the load's way. */
  walkers: readonly Walker[];
  walkerAt(i: number, time: number, out: THREE.Vector3): THREE.Vector3;
  /** Each frame: the people walk. */
  update(time: number, reduced: boolean): void;
  /**
   * How far the whole bridge and its shores have dissolved, 0 to 1, and into which colour (the
   * scene's fog, linear): see `dissolveWith`.
   */
  dissolve: { amount: { value: number }; tint: { value: THREE.Color } };
}

/** Walk length of the deck the people use (m), and where it starts. */
const WALK_FROM = BRIDGE.zNear - 2;
const WALK_LEN = BRIDGE.zNear - BRIDGE.zFar - 4;

/**
 * Lets every material of the bridge dissolve with `dissolve` (made at the gate, like the rest):
 * first into the scene's fog colour, so it sinks into the night with the sea, then, once it is
 * already the colour of what is behind it, out of the frame through a stable screen dither (no
 * sorting and no change of program in flight).
 */
function dissolveWith(group: THREE.Object3D, dissolve: BridgeWorld['dissolve']): void {
  const done = new Set<THREE.Material>();
  group.traverse((o) => {
    const mesh = o as Partial<THREE.Mesh>;
    for (const mat of mesh.material === undefined ? [] : [mesh.material].flat()) {
      if (done.has(mat)) continue;
      done.add(mat);
      const prev = mat.onBeforeCompile.bind(mat);
      mat.onBeforeCompile = (shader, renderer) => {
        prev(shader, renderer);
        shader.uniforms['uDissolve'] = dissolve.amount;
        shader.uniforms['uDissolveTint'] = dissolve.tint;
        shader.fragmentShader = shader.fragmentShader
          .replace(
            'void main() {',
            'uniform float uDissolve;\nuniform vec3 uDissolveTint;\nvoid main() {',
          )
          .replace(
            '#include <dithering_fragment>',
            `#include <dithering_fragment>
  if (uDissolve > 0.0) {
    gl_FragColor.rgb = mix(gl_FragColor.rgb, uDissolveTint, smoothstep(0.0, 0.8, uDissolve));
    float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (n < (uDissolve - 0.8) / 0.2) discard;
  }`,
          );
      };
    }
  });
}

export function createBridge(mobile: boolean): BridgeWorld {
  const group = new THREE.Group();
  group.name = 'bridge';

  // Materials: the render's own, no painted light. Concrete, slate steel, copper, glass.
  const land = new THREE.MeshStandardMaterial({
    color: 0x1e2a2a,
    emissive: 0x122234,
    roughness: 1,
    metalness: 0,
  });
  const farLand = new THREE.MeshStandardMaterial({
    color: 0x151d26,
    emissive: 0x102030,
    roughness: 1,
    metalness: 0,
  });
  const concrete = new THREE.MeshStandardMaterial({
    color: 0x596475,
    emissive: 0x182232,
    roughness: 0.95,
  });
  const steel = new THREE.MeshStandardMaterial({
    color: 0x8096b3,
    emissive: 0x24354c,
    roughness: 0.42,
    metalness: 0.55,
    side: THREE.DoubleSide,
  });
  const surface = new THREE.MeshStandardMaterial({
    color: 0x98adc3,
    emissive: 0x263447,
    roughness: 0.55,
    metalness: 0.15,
    transparent: true,
    opacity: 1,
    side: THREE.DoubleSide,
  });
  const copper = new THREE.MeshStandardMaterial({
    color: 0xc0805a,
    emissive: 0x51372c,
    roughness: 0.38,
    metalness: 0.75,
  });
  const glass = new THREE.MeshStandardMaterial({
    color: 0xa8cbe0,
    roughness: 0.1,
    metalness: 0.2,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.35, 0.55) });

  // 1. Two shores and far hills on the horizon.
  group.add(hill([14, -9, -282], [62, 17, 48], 3, land));
  group.add(hill([-10, -10, -604], [96, 23, 73], 7, land));
  group.add(hill([-328, -14, -470], [98, 30, 210], 11, farLand));
  group.add(hill([260, -16, -520], [140, 34, 240], 13, farLand));
  group.add(hill([-60, -20, -1000], [420, 48, 90], 17, farLand));
  group.add(hill([380, -20, -980], [260, 40, 80], 19, farLand));

  // 2. The deck: walking surface, its slab, and the edge girders that read from the side.
  const half = BRIDGE.width / 2;
  const top = new THREE.Mesh(
    sweep(
      [
        [-half, 0],
        [half, 0],
      ],
      false,
    ),
    surface,
  );
  top.renderOrder = 1;
  group.add(top);
  // The box under it: its two sides are the edge girders (steel); its soffit clears with the
  // surface in Inside / Outside, so the cross beams read as a skeleton over the water.
  for (const side of [-1, 1])
    group.add(
      new THREE.Mesh(
        sweep(
          [
            [side * half, -0.02],
            [side * half, -1.15],
          ],
          false,
        ),
        steel,
      ),
    );
  const soffit = new THREE.Mesh(
    sweep(
      [
        [half, -1.15],
        [-half, -1.15],
      ],
      false,
    ),
    surface,
  );
  group.add(soffit);
  // A narrow kerb along each edge, where the hangers and the parapet posts are fixed.
  for (const side of [-1, 1]) {
    const r = side * (half - 0.12);
    group.add(
      new THREE.Mesh(
        sweep(
          [
            [r - 0.12, 0.16],
            [r + 0.12, 0.16],
            [r + 0.12, 0],
            [r - 0.12, 0],
          ],
          true,
          4,
        ),
        steel,
      ),
    );
  }

  // 3. Cross beams under the surface (shown through the glass): the old ones, weathered, and the
  // new ones that replace them one by one (swap, below).
  const beamGeo = new THREE.BoxGeometry(BRIDGE.width - 0.3, 0.42, 0.18);
  const fresh = new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0.5 });
  const worn = new THREE.MeshStandardMaterial({ color: 0x6b3d2a, roughness: 0.9, metalness: 0.2 });
  const beams = new THREE.InstancedMesh(beamGeo, fresh, BEAMS.length);
  const oldBeams = new THREE.InstancedMesh(beamGeo, worn, BEAMS.length);
  beams.frustumCulled = false;
  oldBeams.frustumCulled = false;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3(1, 1, 1);
  const p = new THREE.Vector3();
  const steelTone = new THREE.Color(0xb4c6d8);
  const loadTone = new THREE.Color(3.2, 0.9, 0.3);
  const tone = new THREE.Color();
  const beamAt = (
    i: number,
    dx: number,
    dy: number,
    s: number,
    target: THREE.InstancedMesh,
  ): void => {
    const z = BEAMS[i] ?? BRIDGE.zNear;
    deckPoint(dx, BRIDGE.deckY - 0.42 + dy, z, p);
    q.setFromAxisAngle(Y, Math.atan(bridgeX(z - 0.5) - bridgeX(z + 0.5)));
    m.compose(p, q, sc.set(s, s, s));
    target.setMatrixAt(i, m);
  };
  const swap = (front: number, span = 1): void => {
    for (let i = 0; i < BEAMS.length; i++) {
      const u = THREE.MathUtils.clamp((front - i) / span, 0, 1);
      // The new one: in from the west below the deck, up into place, warm as it takes the load.
      const slide = 1 - THREE.MathUtils.smoothstep(u, 0, 0.35);
      const lift = 1 - THREE.MathUtils.smoothstep(u, 0.25, 0.45);
      beamAt(i, -slide * 7, -lift * 0.42, u > 0 ? 1 : 0, beams);
      const load =
        THREE.MathUtils.smoothstep(u, 0.4, 0.5) * (1 - THREE.MathUtils.smoothstep(u, 0.7, 1));
      beams.setColorAt(i, tone.copy(steelTone).lerp(loadTone, load));
      // The old one: only once the new one carries, down and away to the east.
      const drop = THREE.MathUtils.smoothstep(u, 0.55, 0.8);
      const away = THREE.MathUtils.smoothstep(u, 0.75, 1);
      beamAt(i, away * 7, -drop * 1.1, u < 1 ? 1 : 0, oldBeams);
    }
    beams.instanceMatrix.needsUpdate = true;
    oldBeams.instanceMatrix.needsUpdate = true;
    if (beams.instanceColor) beams.instanceColor.needsUpdate = true;
  };
  swap(0);
  group.add(beams, oldBeams);
  // Three stringers along the deck under the surface: with the beams, a grid under the glass.
  for (const r of [-1.6, 0, 1.6])
    group.add(
      new THREE.Mesh(
        sweep(
          [
            [r - 0.07, -0.2],
            [r + 0.07, -0.2],
            [r + 0.07, -0.62],
            [r - 0.07, -0.62],
          ],
          true,
          4,
        ),
        steel,
      ),
    );

  // 4. Piers and the arch's two springing blocks.
  const pierGeo = new THREE.BoxGeometry(1, 1, 1);
  const piers = new THREE.InstancedMesh(pierGeo, concrete, PIERS.length);
  PIERS.forEach((z, i) => {
    const springing = z === BRIDGE.archNear || z === BRIDGE.archFar;
    const h = BRIDGE.deckY - 1.15 + 3;
    deckPoint(springing ? 0.6 : 0, -3 + h / 2, z, p);
    q.setFromAxisAngle(Y, Math.atan(bridgeX(z - 0.5) - bridgeX(z + 0.5)));
    m.compose(p, q, sc.set(springing ? BRIDGE.width + 3.4 : 2.6, h, springing ? 5.5 : 2));
    piers.setMatrixAt(i, m);
  });
  group.add(piers);
  // The arch's feet stand on the blocks, at deck level.
  for (const z of [BRIDGE.archNear, BRIDGE.archFar]) {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.6, 3.2), concrete);
    foot.position.set(archX(z), BRIDGE.deckY + 0.5, z);
    group.add(foot);
  }

  // 5. The arch: one box-like steel rib along a parabola.
  const archPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 48; i++) {
    const z = BRIDGE.archNear + ((BRIDGE.archFar - BRIDGE.archNear) * i) / 48;
    archPts.push(new THREE.Vector3(archX(z), archY(z) ?? BRIDGE.deckY, z));
  }
  const archCurve = new THREE.CatmullRomCurve3(archPts);
  const arch = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 120, 0.72, 8, false), steel);
  group.add(arch);

  // 6. Copper hangers from the arch down to the east edge girder.
  const hangerGeo = new THREE.CylinderGeometry(0.05, 0.05, 1, 6, 1);
  const hangers = new THREE.InstancedMesh(hangerGeo, copper, HANGERS.length);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const d = new THREE.Vector3();
  HANGERS.forEach((z, i) => {
    a.set(archX(z), (archY(z) ?? BRIDGE.deckY) - 0.6, z);
    deckPoint(half - 0.12, BRIDGE.deckY + 0.1, z, b);
    d.subVectors(a, b);
    const len = d.length();
    q.setFromUnitVectors(Y, d.normalize());
    m.compose(p.addVectors(a, b).multiplyScalar(0.5), q, sc.set(1, len, 1));
    hangers.setMatrixAt(i, m);
  });
  group.add(hangers);

  // 7. Parapets: glass, a handrail, posts every 3 m, a small warm lamp every 6 m.
  for (const side of [-1, 1]) {
    const r = side * (half - 0.05);
    group.add(
      new THREE.Mesh(
        sweep(
          [
            [r, 0.12],
            [r, 1.08],
          ],
          false,
          4,
        ),
        glass,
      ),
    );
    group.add(
      new THREE.Mesh(
        sweep(
          [
            [r - 0.04, 1.14],
            [r + 0.04, 1.14],
            [r + 0.04, 1.06],
            [r - 0.04, 1.06],
          ],
          true,
          3,
        ),
        steel,
      ),
    );
  }
  const posts: number[] = [];
  for (let z = BRIDGE.zNear - 1.5; z > BRIDGE.zFar; z -= 3) posts.push(z);
  const postGeo = new THREE.BoxGeometry(0.07, 1.1, 0.07);
  const postMesh = new THREE.InstancedMesh(postGeo, steel, posts.length * 2);
  const lampGeo = new THREE.SphereGeometry(0.07, 8, 6);
  const lampMesh = new THREE.InstancedMesh(lampGeo, lamp, Math.ceil(posts.length / 2) * 2);
  let li = 0;
  posts.forEach((z, i) => {
    for (const side of [-1, 1]) {
      deckPoint(side * (half - 0.05), BRIDGE.deckY + 0.6, z, p);
      m.compose(p, q.identity(), sc.set(1, 1, 1));
      postMesh.setMatrixAt(i * 2 + (side > 0 ? 1 : 0), m);
      if (i % 2 === 0) {
        deckPoint(side * (half - 0.05), BRIDGE.deckY + 0.32, z, p);
        m.compose(p, q, sc);
        lampMesh.setMatrixAt(li++, m);
      }
    }
  });
  lampMesh.count = li;
  group.add(postMesh, lampMesh);

  // 8. People crossing, each with a walk of their own (phase, pace, height, which way).
  const r = rng(20210301);
  const count = mobile ? 22 : 36;
  const walkers: Walker[] = [];
  for (let i = 0; i < count; i++) {
    const dir: 1 | -1 = r() < 0.55 ? -1 : 1;
    walkers.push({
      z0: r() * WALK_LEN,
      lane: (dir < 0 ? -1 : 1) * (0.55 + r() * 1.55),
      dir,
      speed: 1.15 + r() * 0.45,
      phase: r() * Math.PI * 2,
      height: 0.92 + r() * 0.14,
    });
  }
  // The first one, close to where he arrives, walking the way he flies.
  const first = walkers[0];
  if (first) {
    first.z0 = 18;
    first.lane = -1.2;
    first.dir = -1;
  }
  // Mostly light clothes (the frames' people read against the dark deck), a few dark ones.
  const cloth = [0xd9ccb2, 0xe6e3dc, 0xb9bec6, 0xc9a97a, 0x7f97b8, 0x8f936e, 0xc26c50, 0x3a465e];
  const skin = [0x8a6450, 0xb08468, 0x5e4236, 0xc59a7e];
  // A little light of their own, so they are people with volume, not cut-out silhouettes against
  // the low sun (the sun is ahead of the camera on the bridge).
  const clothMat = new THREE.MeshStandardMaterial({ roughness: 0.82, emissive: 0x797b80 });
  const darkMat = new THREE.MeshStandardMaterial({ roughness: 0.75, emissive: 0x3b414c });
  const torsoGeo = new THREE.CapsuleGeometry(0.2, 0.36, 4, 10)
    .scale(1, 1, 0.68)
    .translate(0, 1.2, 0);
  const headGeo = new THREE.SphereGeometry(0.112, 12, 10).translate(0, 1.64, 0);
  const legGeo = new THREE.CapsuleGeometry(0.085, 0.72, 3, 8).translate(0, -0.42, 0);
  const armGeo = new THREE.CapsuleGeometry(0.06, 0.5, 3, 8).translate(0, -0.3, 0);
  const torso = new THREE.InstancedMesh(torsoGeo, clothMat, count);
  const head = new THREE.InstancedMesh(headGeo, darkMat, count);
  const legs = new THREE.InstancedMesh(legGeo, darkMat, count * 2);
  const arms = new THREE.InstancedMesh(armGeo, clothMat, count * 2);
  const col = new THREE.Color();
  walkers.forEach((_, i) => {
    torso.setColorAt(i, col.set(cloth[Math.floor(r() * cloth.length)] ?? 0x333333));
    arms.setColorAt(i * 2, col);
    arms.setColorAt(i * 2 + 1, col);
    head.setColorAt(i, col.set(skin[Math.floor(r() * skin.length)] ?? 0x333333));
    const trousers = [0x3a4152, 0x5a5f6a, 0xb8ab90, 0x2a2f3a][Math.floor(r() * 4)] ?? 0x3a4152;
    legs.setColorAt(i * 2, col.set(trousers));
    legs.setColorAt(i * 2 + 1, col);
  });
  for (const im of [torso, head, legs, arms]) {
    im.frustumCulled = false;
    group.add(im);
  }

  const body = new THREE.Matrix4();
  const part = new THREE.Matrix4();
  const pq = new THREE.Quaternion();
  const e = new THREE.Euler();
  const one = new THREE.Vector3(1, 1, 1);
  const off = new THREE.Vector3();

  const walkerAt = (i: number, time: number, out: THREE.Vector3): THREE.Vector3 => {
    const w = walkers[i];
    if (!w) return out.set(0, BRIDGE.deckY, BRIDGE.zNear);
    const along = (((w.z0 + w.dir * -1 * w.speed * time) % WALK_LEN) + WALK_LEN) % WALK_LEN;
    return deckPoint(w.lane, BRIDGE.deckY, WALK_FROM - along, out);
  };

  const dissolve = { amount: { value: 0 }, tint: { value: new THREE.Color() } };
  dissolveWith(group, dissolve);

  return {
    group,
    surface,
    steel,
    swap,
    walkers,
    walkerAt,
    dissolve,
    update(time, reduced) {
      const t = reduced ? 0 : time;
      walkers.forEach((w, i) => {
        walkerAt(i, t, p);
        const along = WALK_FROM - p.z;
        // They step on and off the deck at its ends (the shores), no popping mid span.
        const edge = Math.min(along, WALK_LEN - along);
        const s = THREE.MathUtils.clamp(edge / 2, 0, 1) * w.height;
        const yaw = w.dir < 0 ? 0 : Math.PI;
        const stride = t * w.speed * 1.9 + w.phase;
        const swing = reduced ? 0 : Math.sin(stride) * 0.42;
        p.y += Math.abs(Math.cos(stride)) * 0.035 * s;
        pq.setFromAxisAngle(Y, yaw + Math.atan(bridgeX(p.z - 0.5) - bridgeX(p.z + 0.5)));
        body.compose(p, pq, sc.set(s, s, s));
        torso.setMatrixAt(i, body);
        head.setMatrixAt(i, body);
        for (const side of [-1, 1]) {
          const j = i * 2 + (side > 0 ? 1 : 0);
          part.compose(
            off.set(side * 0.1, 0.9, 0),
            pq.setFromEuler(e.set(-swing * side, 0, 0)),
            one,
          );
          legs.setMatrixAt(j, part.premultiply(body));
          part.compose(
            off.set(side * 0.26, 1.44, 0),
            pq.setFromEuler(e.set(swing * side * 0.8, 0, side * 0.06)),
            one,
          );
          arms.setMatrixAt(j, part.premultiply(body));
        }
      });
      torso.instanceMatrix.needsUpdate = true;
      head.instanceMatrix.needsUpdate = true;
      legs.instanceMatrix.needsUpdate = true;
      arms.instanceMatrix.needsUpdate = true;
    },
  };
}
