/**
 * The hull close-up (stops 0.155 and 0.184 of Saturn's edit): the camera rides the ring of the
 * same ship the visitor saw from afar, over one of its spokes, towards the docking port on the
 * hub. A small mesh drawn in the Horizon's own WebGL context, over the planet's sky and under
 * the 2D canvas, so the rings stay behind it as a faint band and the light is the close-up's
 * (lowSun, the Sun the rings take is lit by).
 *
 * The ship's frame: z along the spin axis, the bow (the docking port) at +z and the drive at
 * -z, the ring in the xy plane. Its axis in the planet's frame is the way the ship moves past the
 * rings at the end of their take (saturn.ts, shipAtProgress), so it is the same ship on the same
 * course. The camera turns with the ring: the hull holds still on screen, and the Sun and the
 * sky turn round it with the progress.
 *
 * Two modules pass close to the lens and hide the change of scale: one from the rings' last
 * stop to the first hull stop (across HULL), one from the second hull stop to the limb (across
 * LIMB), leaving by the bottom and freeing the right of the picture first, where the ship is.
 */
import {
  add,
  cross,
  dot,
  HULL,
  isPortrait,
  LIMB,
  lowSun,
  norm,
  rayAt,
  saturnPose,
  scale,
  shipAtProgress,
  sub,
  type V3,
} from './saturn';

// ---------- the timeline ----------

/** The rings' last stop: the first module comes in from here. */
export const HULL_IN = 0.146;
/** The two hull stops (keyframes 09 and 10 of Elias's captures). */
export const HULL_DARK = 0.155;
export const HULL_LIT = 0.184;
/** The limb's first stop: the second module is gone by here. */
export const HULL_OUT = 0.194;

/** The mesh is on screen from the first module's way in to the second's way out. */
export const hullShows = (p: number): boolean => p > HULL_IN && p < HULL_OUT;
/** The ship itself (not only a passing module) is on screen: between the two cuts. */
export const onHull = (p: number): boolean => p >= HULL && p < LIMB;

// ---------- interpolation ----------

/**
 * Monotone cubic interpolation (Fritsch and Carlson) through keys (x ascending): no overshoot
 * between marks, and no second easing on top of the engine's glide.
 */
export function monotone(xs: readonly number[], ys: readonly number[], x: number): number {
  const n = xs.length;
  if (x <= (xs[0] ?? 0)) return ys[0] ?? 0;
  if (x >= (xs[n - 1] ?? 0)) return ys[n - 1] ?? 0;
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++)
    d.push(((ys[i + 1] ?? 0) - (ys[i] ?? 0)) / ((xs[i + 1] ?? 0) - (xs[i] ?? 0)));
  const m: number[] = [d[0] ?? 0];
  for (let i = 1; i < n - 1; i++) {
    const a = d[i - 1] ?? 0;
    const b = d[i] ?? 0;
    m.push(a * b <= 0 ? 0 : (3 * a * b) / (2 * Math.max(a, b) + Math.min(a, b)) || 0);
  }
  m.push(d[n - 2] ?? 0);
  let k = 0;
  while (x > (xs[k + 1] ?? 0)) k++;
  const x0 = xs[k] ?? 0;
  const h = (xs[k + 1] ?? 0) - x0;
  const t = (x - x0) / h;
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * (ys[k] ?? 0) +
    (t3 - 2 * t2 + t) * h * (m[k] ?? 0) +
    (-2 * t3 + 3 * t2) * (ys[k + 1] ?? 0) +
    (t3 - t2) * h * (m[k + 1] ?? 0)
  );
}

// ---------- the ship's measures (ship units: the ring's radius is 10) ----------

const RING_R = 10;
/** The ring's tube: half its depth across the ring and half its width along the axis. */
const TUBE_DR = 0.8;
const RING_MODULES = 32;
/** The spokes: half widths across (tangential) and along the axis, and their sections. */
const SPOKE_W = 0.5;
const HUB_R = 2.3;
const HUB_Z = 0.8;
/** The docking collar: its outer radius (the port's outer diameter on screen is twice this). */
export const PORT_R = 1.55;
const PORT_TOP = 1.75;
/** The drive end of the spine. */
const SPINE_END = -13;

// Materials, read by the fragment shader.
const ALLOY = 0;
const JOINT = 1;
const RADIATOR = 2;
const BLANKET = 3;
const WELL = 4;

/** One vertex: position, normal, tangent (the face's u), uv and face size (m), material, ao. */
export const STRIDE = 18;

/** Options for a quad: smooth normals at its corners, and where its uv starts and how large
 * its face counts as (an edge only shows at a real edge: a band round a drum has none). */
interface QuadOpts {
  flip?: boolean;
  normals?: readonly [V3, V3, V3, V3];
  uv0?: readonly [number, number];
  size?: readonly [number, number];
}

interface Builder {
  data: number[];
  /**
   * A quad by its corners (00, 10, 11, 01), the material, and how much contact shadow each
   * edge takes (u = 0, u = 1, v = 0, v = 1). The normal is u x v unless given.
   */
  quad4(
    p00: V3,
    p10: V3,
    p11: V3,
    p01: V3,
    mat: number,
    ao?: readonly number[],
    o?: QuadOpts,
  ): void;
  /** A parallelogram: origin and its u and v edges. */
  quad(o: V3, u: V3, v: V3, mat: number, ao?: readonly number[], flip?: boolean): void;
}

/** Far from any edge: a face that runs on round a drum or along a tube. */
export const ENDLESS = 1e4;

function builder(): Builder {
  const data: number[] = [];
  const b: Builder = {
    data,
    quad4(p00, p10, p11, p01, mat, ao = [0, 0, 0, 0], o = {}) {
      const u = sub(p10, p00);
      const v = sub(p01, p00);
      const lu = Math.hypot(...u);
      const lv = Math.hypot(...v);
      let n = norm(cross(u, v));
      if (o.flip) n = scale(n, -1);
      const t = scale(u, 1 / Math.max(lu, 1e-6));
      const [u0, v0] = o.uv0 ?? [0, 0];
      const [su, sv] = o.size ?? [lu, lv];
      const corner = (p: V3, a: number, bb: number, nn: V3): number[] => [
        ...p,
        ...(o.flip && o.normals ? scale(nn, -1) : nn),
        ...t,
        u0 + a * lu,
        v0 + bb * lv,
        su,
        sv,
        mat,
        ao[0] ?? 0,
        ao[1] ?? 0,
        ao[2] ?? 0,
        ao[3] ?? 0,
      ];
      const ns = o.normals ?? [n, n, n, n];
      const c00 = corner(p00, 0, 0, ns[0]);
      const c10 = corner(p10, 1, 0, ns[1]);
      const c11 = corner(p11, 1, 1, ns[2]);
      const c01 = corner(p01, 0, 1, ns[3]);
      data.push(...c00, ...c10, ...c11, ...c00, ...c11, ...c01);
    },
    quad(o, u, v, mat, ao = [0, 0, 0, 0], flip = false) {
      b.quad4(o, add(o, u), add(o, add(u, v)), add(o, v), mat, ao, { flip });
    },
  };
  return b;
}

/**
 * A box: center, its three axes (unit) and half sizes, a material per face pair, and the
 * contact shadow along the edges that meet the face at -ez (where it sits on its parent).
 */
function box(
  b: Builder,
  c: V3,
  ex: V3,
  ey: V3,
  ez: V3,
  hx: number,
  hy: number,
  hz: number,
  mats: { x?: number; y?: number; top?: number; bottom?: number },
  seat = 0,
): void {
  const X = scale(ex, hx);
  const Y = scale(ey, hy);
  const Z = scale(ez, hz);
  const at = (a: number, bb: number, cc: number): V3 =>
    add(c, add(scale(X, a), add(scale(Y, bb), scale(Z, cc))));
  const mx = mats.x ?? ALLOY;
  const my = mats.y ?? ALLOY;
  // +z (top) and -z faces.
  b.quad(at(-1, -1, 1), scale(X, 2), scale(Y, 2), mats.top ?? ALLOY);
  b.quad(at(-1, 1, -1), scale(X, 2), scale(Y, -2), mats.bottom ?? ALLOY);
  // The four sides: v runs from the seat (-z) up, so v = 0 takes the contact shadow.
  const s = [0, 0, seat, 0];
  b.quad(at(1, -1, -1), scale(Y, 2), scale(Z, 2), mx, s);
  b.quad(at(-1, 1, -1), scale(Y, -2), scale(Z, 2), mx, s);
  b.quad(at(1, 1, -1), scale(X, -2), scale(Z, 2), my, s);
  b.quad(at(-1, -1, -1), scale(X, 2), scale(Z, 2), my, s);
}

/** A ring of quads round the axis: radius r0 at z0 to radius r1 at z1, facing out (or in). */
function band(
  b: Builder,
  r0: number,
  z0: number,
  r1: number,
  z1: number,
  mat: number,
  segs: number,
  inward = false,
  ao: readonly number[] = [0, 0, 0, 0],
): void {
  const at = (r: number, a: number, z: number): V3 => [r * Math.cos(a), r * Math.sin(a), z];
  // The surface's normal round the axis: the profile's slope turned out (smooth shading).
  const dr = r1 - r0;
  const dz = z1 - z0;
  const l = Math.hypot(dr, dz) || 1;
  const nAt = (a: number): V3 => [(dz / l) * Math.cos(a), (dz / l) * Math.sin(a), -dr / l];
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    // u round (no edges there), v from (r0, z0) to (r1, z1).
    const n0 = nAt(a0);
    const n1 = nAt(a1);
    b.quad4(at(r0, a0, z0), at(r0, a1, z0), at(r1, a1, z1), at(r1, a0, z1), mat, ao, {
      flip: inward,
      normals: [n0, n1, n1, n0],
      uv0: [ENDLESS / 2 + a0 * Math.max(r0, r1), 0],
      size: [ENDLESS, l],
    });
  }
}

/** Unit vectors across a spoke at angle a: along it (s) and across it (t). */
const spokeAxes = (a: number): { s: V3; t: V3 } => ({
  s: [Math.cos(a), Math.sin(a), 0],
  t: [-Math.sin(a), Math.cos(a), 0],
});

/** A deterministic hash for the panel layout, so the mesh is the same on every load. */
const pick = (i: number): number => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * A faceted tube along a path: at each step a center and two unit vectors across it, a radius
 * and the number of sides. Each facet of each step is one quad, u along the path and v round,
 * with the material the callback gives (step, side). The first facet is centred on `n1`.
 */
function tube(
  b: Builder,
  at: (t: number) => { c: V3; n1: V3; n2: V3 },
  steps: number,
  sides: number,
  r: number,
  mat: (step: number, side: number) => number,
  ao: readonly number[] = [0, 0, 0, 0],
  inward = false,
): void {
  // The flat facets' corners sit on a circle of radius r / cos(half a facet), so a face is at r.
  const rc = r / Math.cos(Math.PI / sides);
  const ring = (t: number): V3[] => {
    const { c, n1, n2 } = at(t);
    const out: V3[] = [];
    for (let k = 0; k <= sides; k++) {
      const a = ((k - 0.5) / sides) * Math.PI * 2;
      out.push(add(c, add(scale(n1, rc * Math.cos(a)), scale(n2, rc * Math.sin(a)))));
    }
    return out;
  };
  let prev = ring(0);
  let along = 0;
  for (let i = 0; i < steps; i++) {
    const next = ring((i + 1) / steps);
    const step = Math.hypot(...sub(at((i + 1) / steps).c, at(i / steps).c));
    for (let k = 0; k < sides; k++) {
      const p00 = prev[k] ?? [0, 0, 0];
      const p01 = prev[k + 1] ?? [0, 0, 0];
      const p10 = next[k] ?? [0, 0, 0];
      const p11 = next[k + 1] ?? [0, 0, 0];
      // u along the path, v round the tube: the normal (u x v) points out. A long tube (the
      // ring) runs on without an edge from one step to the next.
      b.quad4(p00, p10, p11, p01, mat(i, k), ao, {
        flip: inward,
        ...(steps > 1
          ? { uv0: [ENDLESS / 2 + along, 0], size: [ENDLESS, Math.hypot(...sub(p01, p00))] }
          : {}),
      });
    }
    along += step;
    prev = next;
  }
}

/** A straight tube from a to b (a disk cap at each end if asked). */
function rod(
  b: Builder,
  a: V3,
  e: V3,
  n1: V3,
  sides: number,
  r: number,
  mat: (step: number, side: number) => number,
  steps = 1,
  caps = true,
): void {
  const ax = norm(sub(e, a));
  const n2 = cross(ax, n1);
  tube(b, (t) => ({ c: add(a, scale(sub(e, a), t)), n1, n2 }), steps, sides, r, mat);
  if (!caps) return;
  const rc = r / Math.cos(Math.PI / sides);
  for (const [c, dir] of [
    [a, -1],
    [e, 1],
  ] as const) {
    for (let k = 0; k < sides; k++) {
      const a0 = ((k - 0.5) / sides) * Math.PI * 2;
      const a1 = ((k + 0.5) / sides) * Math.PI * 2;
      const p0 = add(c, add(scale(n1, rc * Math.cos(a0)), scale(n2, rc * Math.sin(a0))));
      const p1 = add(c, add(scale(n1, rc * Math.cos(a1)), scale(n2, rc * Math.sin(a1))));
      // A thin wedge to the center: u along the rim, v inwards.
      b.quad(p0, sub(p1, p0), sub(c, p0), mat(0, k), [0, 0, 0, 0], dir < 0);
    }
  }
}

/** The ship: ring, spokes, hub, docking collar and the spine aft. Built once. */
export function shipMesh(): Float32Array {
  const b = builder();
  const z: V3 = [0, 0, 1];
  // The ring: an eight-sided tube in pressurised modules, each its own skin on each facet, a
  // graphite joint proud of the tube between two modules.
  const modules = RING_MODULES;
  const per = 3;
  const onRing = (a: number, r: number): { c: V3; n1: V3; n2: V3 } => {
    const { s } = spokeAxes(a);
    return { c: scale(s, r), n1: z, n2: s };
  };
  tube(
    b,
    (t) => onRing(t * Math.PI * 2, RING_R),
    modules * per,
    8,
    TUBE_DR,
    (i, k) => {
      const m = Math.floor(i / per);
      const h = pick(m * 8 + k);
      // Facets 2 (outboard) and 6 (inboard) carry radiators on some modules.
      if ((k === 2 || k === 6) && pick(m + 50) > 0.55) return RADIATOR;
      return h < 0.18 ? BLANKET : ALLOY;
    },
  );
  for (let m = 0; m < modules; m++) {
    const a = (m / modules) * Math.PI * 2;
    tube(
      b,
      (t) => onRing(a + (t - 0.5) * 0.02, RING_R),
      1,
      8,
      TUBE_DR + 0.07,
      () => JOINT,
    );
  }
  // Four spokes, eight-sided, in sections with joints, from the hub out to the ring.
  for (let k = 0; k < 4; k++) {
    const { s, t } = spokeAxes((k * Math.PI) / 2 - Math.PI / 2);
    const from = HUB_R - 0.1;
    const to = RING_R - TUBE_DR * 0.6;
    const sections = 5;
    const len = (to - from) / sections;
    for (let j = 0; j < sections; j++) {
      const a = scale(s, from + len * j + 0.06);
      const e = scale(s, from + len * (j + 1) - 0.06);
      const kind = pick(k * 11 + j);
      rod(
        b,
        a,
        e,
        z,
        8,
        SPOKE_W,
        (_i, side) =>
          side % 4 === 2 && kind < 0.5 ? RADIATOR : kind > 0.75 && side % 2 ? BLANKET : ALLOY,
        1,
        false,
      );
      // The joint between two sections, a little proud of them.
      if (j > 0)
        rod(
          b,
          scale(s, from + len * j - 0.1),
          scale(s, from + len * j + 0.1),
          z,
          8,
          SPOKE_W + 0.09,
          () => JOINT,
        );
    }
    // A cable race along one flank.
    rod(
      b,
      add(scale(s, from + 0.4), add(scale(t, SPOKE_W + 0.04), scale(z, 0.18))),
      add(scale(s, to - 0.4), add(scale(t, SPOKE_W + 0.04), scale(z, 0.18))),
      z,
      6,
      0.08,
      () => JOINT,
    );
    // The foot where it meets the ring: a flared collar.
    rod(b, scale(s, to - 0.25), scale(s, to + 0.15), z, 8, SPOKE_W + 0.2, () => JOINT);
  }
  // The hub: a broad, short drum, a bearing ring round it, its bow face.
  rod(
    b,
    scale(z, -HUB_Z),
    scale(z, HUB_Z),
    [1, 0, 0],
    24,
    HUB_R,
    (_i, k) => (k % 6 === 3 ? RADIATOR : ALLOY),
    2,
    false,
  );
  rod(b, scale(z, -0.25), scale(z, 0.05), [1, 0, 0], 24, HUB_R + 0.1, () => JOINT, 1, false);
  band(b, HUB_R, HUB_Z, PORT_R + 0.12, HUB_Z, ALLOY, 48, false, [0, 0, 0, 1]);
  band(b, HUB_R, -HUB_Z, 0.7, -HUB_Z, ALLOY, 24, true);
  // The docking collar: a drum, then two chamfered lips round the well.
  band(b, PORT_R, HUB_Z, PORT_R, PORT_TOP - 0.32, ALLOY, 64, false, [0, 0, 1, 0]);
  // The outer lip: a chamfer up to a flat land.
  band(b, PORT_R, PORT_TOP - 0.32, 1.33, PORT_TOP, ALLOY, 64);
  band(b, 1.33, PORT_TOP, 1.12, PORT_TOP, ALLOY, 64);
  // The inner lip: a chamfer down to a second, lower land, then into the well.
  band(b, 1.12, PORT_TOP, 0.98, PORT_TOP - 0.16, ALLOY, 64);
  band(b, 0.98, PORT_TOP - 0.16, 0.86, PORT_TOP - 0.16, JOINT, 64);
  band(b, 0.86, PORT_TOP - 0.16, 0.76, PORT_TOP - 0.28, ALLOY, 64);
  // The well, in shadow, and the hatch at its floor.
  band(b, 0.76, PORT_TOP - 0.28, 0.76, HUB_Z - 0.3, WELL, 64, true);
  band(b, 0.76, HUB_Z - 0.3, 0.0, HUB_Z - 0.3, WELL, 64);
  // Latches round the outer land.
  for (let i = 0; i < 8; i++) {
    const { s, t } = spokeAxes((i / 8) * Math.PI * 2 + 0.2);
    box(b, add(scale(s, 1.23), scale(z, PORT_TOP + 0.03)), s, t, z, 0.07, 0.045, 0.03, {}, 1);
  }
  // The spine aft to the drive, with two tanks on it.
  rod(b, scale(z, SPINE_END), scale(z, -HUB_Z), [1, 0, 0], 12, 0.62, () => ALLOY, 4, false);
  for (const zc of [-4.2, -7.6]) {
    rod(b, scale(z, zc - 1.3), scale(z, zc + 1.3), [1, 0, 0], 16, 1.1, () => BLANKET, 1, true);
  }
  band(b, 0.62, SPINE_END, 1.4, SPINE_END - 1.6, JOINT, 24, true);
  return new Float32Array(b.data);
}

/** A module passing close to the lens: a panelled slab, its face to the camera. */
export const MODULE = { hx: 2.4, hy: 2.6, hz: 0.45 } as const;

export function moduleMesh(): Float32Array {
  const b = builder();
  const { hx, hy, hz } = MODULE;
  box(b, [0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], hx, hy, hz, {
    x: JOINT,
    y: ALLOY,
    top: ALLOY,
    bottom: ALLOY,
  });
  // A recessed radiator and a raised plate on the face the camera sees (-z).
  box(
    b,
    [0.4, -0.7, -hz - 0.03],
    [1, 0, 0],
    [0, -1, 0],
    [0, 0, -1],
    0.7,
    0.9,
    0.03,
    {
      top: RADIATOR,
    },
    1,
  );
  box(
    b,
    [-0.6, 1.0, -hz - 0.04],
    [1, 0, 0],
    [0, -1, 0],
    [0, 0, -1],
    0.55,
    0.5,
    0.04,
    {
      top: BLANKET,
    },
    1,
  );
  // Graphite ribs across it.
  for (const y of [-1.8, 0.1, 1.9]) {
    box(b, [0, y, -hz - 0.05], [1, 0, 0], [0, -1, 0], [0, 0, -1], hx + 0.02, 0.07, 0.05, {
      x: JOINT,
      y: JOINT,
      top: JOINT,
      bottom: JOINT,
    });
  }
  return new Float32Array(b.data);
}

// ---------- the camera ----------

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

/**
 * The marks of the take, wide and upright screens. Port: where the port's center lands
 * (fractions of the width and height from the top left) and its outer diameter (fraction of
 * the width). Elev: the camera's height over the ring plane seen from the port. Az: how far it
 * stands beside the near spoke. Roll: the picture's turn. Sun: the ring's turn against the sky,
 * which carries the light across the faces (dark at 0.155, lit at 0.184). Gain: the exposure
 * before the tone mapping (E).
 */
const KEYS = [HULL, HULL_DARK, HULL_LIT, LIMB] as const;
interface Marks {
  x: readonly number[];
  y: readonly number[];
  d: readonly number[];
  elev: readonly number[];
  az: readonly number[];
  roll: readonly number[];
  sun: readonly number[];
  gain: readonly number[];
  fill: readonly number[];
}
const WIDE: Marks = {
  x: [0.5, 0.48, 0.35, 0.3],
  y: [0.46, 0.43, 0.35, 0.32],
  d: [0.15, 0.17, 0.21, 0.225],
  elev: [0.78, 0.72, 0.6, 0.56],
  az: [0.8, 0.75, 0.55, 0.5],
  roll: [0.1, 0.08, 0.0, -0.02],
  sun: [1.45, 1.6, 2.95, 3.1],
  gain: [0.72, 0.78, 1, 1],
  fill: [1, 1, 0, 0],
};
const TALL: Marks = {
  x: [0.52, 0.52, 0.44, 0.41],
  y: [0.42, 0.4, 0.36, 0.34],
  d: [0.27, 0.3, 0.37, 0.39],
  elev: [0.8, 0.74, 0.62, 0.58],
  az: [0.42, 0.36, 0.2, 0.16],
  roll: [-0.12, -0.14, -0.2, -0.22],
  sun: [1.45, 1.6, 2.95, 3.1],
  gain: [0.72, 0.78, 1, 1],
  fill: [1, 1, 0, 0],
};

/** The lens: vertical field of view (radians), 48° wide and 62° upright. */
export const hullFov = (aspect: number): number => ((isPortrait(aspect) ? 62 : 48) * Math.PI) / 180;
/** The same lens in the Saturn shader's unit: a ray at the top edge is fw + fov / 2 up. */
export const fovUnit = (aspect: number): number => 2 * Math.tan(hullFov(aspect) / 2);

/** The ship's frame in the planet's: its axes, as columns (x, y, z), z the axis. */
export interface ShipFrame {
  x: V3;
  y: V3;
  z: V3;
}
export const toWorld = (f: ShipFrame, v: V3): V3 =>
  add(scale(f.x, v[0]), add(scale(f.y, v[1]), scale(f.z, v[2])));
export const toShip = (f: ShipFrame, v: V3): V3 => [dot(v, f.x), dot(v, f.y), dot(v, f.z)];

/**
 * The ship's spin axis in the planet's frame: the way it moves past the rings at the end of
 * their take, the camera's pan taken out (as saturn.ts does at the limb).
 */
export function shipAxis(aspect: number): V3 {
  const h = 900;
  const w = h * aspect;
  const p = HULL_IN;
  const e = 1e-3;
  const a = shipAtProgress(p, w, h);
  const b = shipAtProgress(p + e, w, h);
  if (!a || !b) return [0, 0, 1];
  return norm(
    sub(rayAt(saturnPose(p + e, aspect), b.x, b.y), rayAt(saturnPose(p, aspect), a.x, a.y)),
  );
}

/** The camera on the ring at p: where it is and where it looks, in the ship's frame. */
export interface HullShot {
  frame: ShipFrame;
  cam: V3;
  fw: V3;
  rt: V3;
  up: V3;
  /** The lens, in the Saturn shader's unit. */
  fov: number;
  /** The Sun and the planet seen from the ship, in its frame. */
  light: V3;
  planet: V3;
  /** Exposure before the tone mapping. */
  gain: number;
  /**
   * The backlit mark's fill, 0 to 1: a soft light from the camera's side that keeps the faces in
   * shadow (the near joint, its bevels) apart from the black sky. Gone by the lit mark.
   */
  fill: number;
}

/** A camera's right and up for a forward direction, upright to `ref`, turned by a roll. */
function aim(fw: V3, ref: V3, roll: number): { rt: V3; up: V3 } {
  const rt0 = norm(cross(fw, ref));
  const up0 = cross(rt0, fw);
  return {
    rt: add(scale(rt0, Math.cos(roll)), scale(up0, Math.sin(roll))),
    up: add(scale(up0, Math.cos(roll)), scale(rt0, -Math.sin(roll))),
  };
}

export function hullShot(p: number, aspect: number): HullShot {
  const m = isPortrait(aspect) ? TALL : WIDE;
  const at = (ys: readonly number[]): number => monotone(KEYS, ys, clamp(p, HULL, LIMB));
  const fov = fovUnit(aspect);
  // The distance that gives the port its diameter on screen.
  const dist = (2 * PORT_R) / (at(m.d) * aspect * fov);
  const elev = at(m.elev);
  const az = at(m.az);
  // The near spoke runs along -y of the ship's frame: the camera rides over its outer end.
  const target: V3 = [0, 0, PORT_TOP - 0.1];
  const dir: V3 = [Math.sin(az) * Math.cos(elev), -Math.cos(az) * Math.cos(elev), Math.sin(elev)];
  const cam = add(target, scale(dir, dist));
  // Turn the view until the port's center lands on its mark.
  // Marks are read in the picture between the cinema bars (Horizon.astro: 2.39 to 1), as in
  // Elias's captures; a phone has no bars.
  const picture = isPortrait(aspect) ? 1 : Math.min(1, aspect / 2.39);
  const sx = (at(m.x) - 0.5) * aspect;
  const sy = (0.5 - at(m.y)) * picture;
  const roll = at(m.roll);
  const d = norm(sub(target, cam));
  let fw = d;
  for (let i = 0; i < 8; i++) {
    const { rt, up } = aim(fw, [0, 0, 1], roll);
    const off = scale(add(scale(rt, sx), scale(up, sy)), fov);
    fw = norm(sub(scale(d, 1 / Math.max(dot(d, fw), 0.2)), off));
  }
  const { rt, up } = aim(fw, [0, 0, 1], roll);
  // The ship's frame in the planet's: its axis, and the ring's turn against the sky.
  const ax = shipAxis(aspect);
  const x0 = norm(cross([0, 1, 0], ax));
  const y0 = cross(ax, x0);
  const a = at(m.sun);
  const turned = (k: number): ShipFrame => ({
    x: add(scale(x0, Math.cos(k)), scale(y0, Math.sin(k))),
    y: add(scale(y0, Math.cos(k)), scale(x0, -Math.sin(k))),
    z: ax,
  });
  const lit = turned(a);
  const frame = lit;
  const pos = saturnPose(HULL_IN, aspect).pos;
  return {
    frame,
    cam,
    fw,
    rt,
    up,
    fov,
    light: toShip(lit, lowSun),
    planet: toShip(lit, norm(scale(pos, -1))),
    gain: at(m.gain),
    fill: at(m.fill),
  };
}

// ---------- the modules that pass the lens ----------

/** A module's place in the camera's frame (x right, y up, z ahead) and its turn. */
export interface Pass {
  c: V3;
  /** Its axes in the camera's frame (columns). */
  ax: [V3, V3, V3];
}

const ease = (t: number): number => t * t * (3 - 2 * t);
const turn = (roll: number, yaw: number): [V3, V3, V3] => {
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  // Yaw about the camera's up, then roll about its view axis.
  const x: V3 = [cy * cr, cy * sr, sy];
  const y: V3 = [-sr, cr, 0];
  const z: V3 = [-sy * cr, -sy * sr, cy];
  return [x, y, z];
};

/** v turned about the unit axis k by the angle whose cosine and sine are c and s (Rodrigues). */
const rotate = (v: V3, k: V3, c: number, s: number): V3 =>
  add(add(scale(v, c), scale(cross(k, v), s)), scale(k, dot(k, v) * (1 - c)));

/**
 * The module's face leans towards the Sun (L, in the camera's frame), so it crosses the lens
 * lit, its panels readable, never as a black frame.
 */
function lean(pass: Pass, L: V3): Pass {
  const ax: [V3, V3, V3] = [...pass.ax];
  const face = scale(ax[2], -1);
  const side = sub(L, scale(face, dot(L, face)));
  const want = norm(add(face, scale(side, 0.6)));
  const k = cross(face, want);
  const s = Math.hypot(...k);
  if (s < 1e-6) return pass;
  const kn = scale(k, 1 / s);
  const c = dot(face, want);
  return {
    c: pass.c,
    ax: [rotate(ax[0], kn, c, s), rotate(ax[1], kn, c, s), rotate(ax[2], kn, c, s)],
  };
}

/**
 * Where the passing module is at p, or null. The first sweeps right to left through the cut
 * into the hull (full cover at HULL), the second drops from the top through the cut out to the
 * limb and leaves by the bottom, its top edge low on the right so the right clears first.
 */
export function passAt(p: number, aspect: number): Pass | null {
  const base = passBase(p, aspect);
  if (!base) return null;
  const shot = hullShot(p, aspect);
  const L = norm(shot.light);
  return lean(base, [dot(L, shot.rt), dot(L, shot.up), dot(L, shot.fw)]);
}

function passBase(p: number, aspect: number): Pass | null {
  const phone = isPortrait(aspect);
  const reach = phone ? 1.0 : 1.5;
  if (p > HULL_IN && p < HULL_DARK) {
    // From off the right edge to off the left, slowing as it covers the lens so the cut at
    // HULL has room on both sides. The face leans to the Sun, so its middle sits right of center.
    const out = MODULE.hx + reach;
    const mid = phone ? 0 : 0.9;
    const x = monotone(
      [HULL_IN, HULL - 0.0015, HULL + 0.0015, HULL_DARK],
      [out + 0.4, mid + 0.6, mid - 0.6, -out - 0.4],
      p,
    );
    return { c: [x, 0.1, 1.05], ax: turn(-0.2, 0.35) };
  }
  if (p > HULL_LIT && p < HULL_OUT) {
    const t = (p - HULL_LIT) / (HULL_OUT - HULL_LIT);
    const k = (LIMB - HULL_LIT) / (HULL_OUT - HULL_LIT);
    const u = monotone([0, k - 0.15, k + 0.15, 1], [0, 0.42, 0.58, 1], t);
    const tall = phone ? 2.2 : 2.0;
    const y = mix(MODULE.hy + tall, -MODULE.hy - tall, ease(u));
    return { c: [0, y, 1.05], ax: turn(-0.5, -0.25) };
  }
  return null;
}

/** The passing module's corners on screen (fractions of the height from the middle, y up). */
function passOutline(pass: Pass, fov: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  const { hx, hy, hz } = MODULE;
  for (const a of [-1, 1])
    for (const b of [-1, 1])
      for (const c of [-1, 1]) {
        const v = add(
          pass.c,
          add(scale(pass.ax[0], a * hx), add(scale(pass.ax[1], b * hy), scale(pass.ax[2], c * hz))),
        );
        const z = Math.max(v[2], 0.05);
        out.push({ x: v[0] / z / fov, y: v[1] / z / fov });
      }
  return out;
}

/**
 * How much of a point on screen (fractions of the height from the middle, y up) the passing
 * module hides: 1 inside its outline, 0 outside, a pixel-wide ramp at the edge (px: a pixel in
 * those units). The 2D ship takes it, so it goes behind the module with the planet's sky.
 */
export function passCover(p: number, aspect: number, x: number, y: number, px: number): number {
  const pass = passAt(p, aspect);
  if (!pass) return 0;
  const pts = passOutline(pass, fovUnit(aspect));
  // The convex hull (gift wrapping: eight points).
  const hull: { x: number; y: number }[] = [];
  let start = pts.reduce((a, b) => (b.x < a.x ? b : a));
  let cur = start;
  for (let guard = 0; guard < 10; guard++) {
    hull.push(cur);
    let next = pts[0] ?? cur;
    for (const q of pts) {
      if (next === cur) next = q;
      const c = (next.x - cur.x) * (q.y - cur.y) - (next.y - cur.y) * (q.x - cur.x);
      if (c < 0) next = q;
    }
    cur = next;
    if (cur === start) break;
  }
  start = hull[0] ?? start;
  // Signed distance to the hull (counter-clockwise): the smallest inward distance.
  let inside = Infinity;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i] ?? start;
    const b = hull[(i + 1) % hull.length] ?? start;
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const l = Math.hypot(ex, ey) || 1;
    inside = Math.min(inside, (ex * (y - a.y) - ey * (x - a.x)) / l);
  }
  return clamp(0.5 + inside / Math.max(px, 1e-6), 0, 1);
}

/** The passing module's placement in the ship's frame, for the renderer. */
export function passInShip(pass: Pass, shot: HullShot): { c: V3; ax: [V3, V3, V3] } {
  const toS = (v: V3): V3 =>
    add(scale(shot.rt, v[0]), add(scale(shot.up, v[1]), scale(shot.fw, v[2])));
  return { c: add(shot.cam, toS(pass.c)), ax: [toS(pass.ax[0]), toS(pass.ax[1]), toS(pass.ax[2])] };
}

/** Sanity for the camera: where a point of the ship lands on screen (for the tests). */
export function onScreen(shot: HullShot, v: V3): { x: number; y: number; z: number } {
  const d = sub(v, shot.cam);
  const z = dot(d, shot.fw);
  return { x: dot(d, shot.rt) / z / shot.fov, y: dot(d, shot.up) / z / shot.fov, z };
}
