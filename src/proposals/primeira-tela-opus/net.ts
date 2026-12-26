/**
 * The hanging model: his church as strings and weights, before it is a church. It is how arches
 * were designed before computers: a chain that only hangs is in pure tension, so the same line
 * turned over stands in pure compression.
 *
 * The plan is the one of the trip (stages/church-plan.ts): six gabled frames 6 m apart, eaves at
 * +10, ridge at +12.10, no bell tower. Between the frames hang lighter ones, so the walls and the
 * roof read as veils. For each knot the weight is worked out from the pull of its strings, so the
 * whole thing is in balance where the plan wants it: gravity keeps the shape, nothing else does,
 * and it finds it again when it is disturbed.
 *
 * Units: 1 = 1 / SCALE metres of the building. The strings hang from y = HEIGHT, and the ridge's
 * plumb bobs (PLUMB long) touch the water at y = 0.
 */
export const SCALE = 5.6 / 12.1;
export const PLUMB = 0.2;
export const HEIGHT = 5.6 + PLUMB - 0.012;
/** The plan, in model units. */
export const HALF = 7 * SCALE;
export const KNEE = 10 * SCALE;
export const RING = 5.5 * SCALE;
export const RIDGE = 12.1 * SCALE;
export const DOOR = 2.4 * SCALE;
export const BAY = 6 * SCALE;
export const BAYS = 5;
/** The facade, and the back wall. */
export const FRONT = 3;
export const BACK = FRONT - BAY * BAYS;
/** Where the side stays are tied, out from the wall. */
const STAY = 2.1;

/** Lighter frames between two of the building's own. */
const BETWEEN = 4;
const WALL = 9;
const SLOPE = 8;

export type Face = 'side' | 'roof' | 'gable';
export interface Quad {
  n: [number, number, number, number];
  face: Face;
}

export interface Net {
  count: number;
  /** Position now, at the last step, at rest, and on the plan; 1 / mass (0: tied). */
  pos: Float32Array;
  prev: Float32Array;
  rest: Float32Array;
  plan: Float32Array;
  inv: Float32Array;
  /** Pairs of knots, their length, and how thick each string is. */
  edges: Uint16Array;
  lengths: Float32Array;
  weight: Float32Array;
  quads: Quad[];
  /** Knots that carry a visible weight, and how big. */
  bobs: { n: number; size: number }[];
  /** The ridge knots over the water, front to back: they carry the plumb bobs. */
  tips: number[];
}

const at = (a: ArrayLike<number>, i: number): number => a[i] ?? 0;

export function createNet(): Net {
  const p: number[] = [];
  const plan: number[] = [];
  const tied: boolean[] = [];
  const edges: number[] = [];
  const pull: number[] = [];
  const thick: number[] = [];
  const quads: Quad[] = [];
  const bobs: Net['bobs'] = [];
  const tips: number[] = [];

  /** A knot `up` metres of building over the floor, hung `sag` lower than the plan. */
  const knot = (x: number, up: number, z: number, isTied: boolean, sag = 0): number => {
    p.push(x, HEIGHT - up - sag, z);
    plan.push(x, HEIGHT - up, z);
    tied.push(isTied);
    return tied.length - 1;
  };
  const tie = (a: number, b: number, q: number, t: number): void => {
    edges.push(a, b);
    pull.push(q);
    thick.push(t);
  };

  const sections = BAYS * BETWEEN + 1;
  const across = 2 * WALL + 2 * SLOPE;
  const frame: number[][] = [];
  for (let s = 0; s < sections; s++) {
    const main = s % BETWEEN === 0;
    const z = FRONT - (s / BETWEEN) * BAY;
    const t = main ? 1.25 : 0.42;
    const ids: number[] = [];
    for (let i = 0; i <= across; i++) {
      let x: number;
      let up: number;
      let sag = 0;
      const j = Math.min(i, across - i);
      if (j <= WALL) {
        x = HALF;
        up = (KNEE * j) / WALL;
      } else {
        const f = (j - WALL) / SLOPE;
        x = HALF * (1 - f);
        up = KNEE + (RIDGE - KNEE) * f;
        sag = 0.05 * 4 * f * (1 - f);
      }
      ids.push(knot(i <= across / 2 ? -x : x, up, z, j === 0, sag));
    }
    const rafter = 1;
    for (let i = 0; i < across; i++) {
      const j = Math.min(i, across - 1 - i);
      // Down the wall the pull grows towards the tie: each string carries what hangs below it.
      const q = j < WALL ? 1.6 + (WALL - j) * 0.09 : rafter;
      tie(ids[i] ?? 0, ids[i + 1] ?? 0, q, t);
    }
    // The stays: they hold the eaves out against the pull of the roof. In the building the stiff
    // knee of the frame does it, which is why it needs no buttress.
    for (const side of [0, 1]) {
      const knee = ids[side ? across - WALL : WALL] ?? 0;
      const foot = knot((side ? 1 : -1) * (HALF + STAY), 0, z, true);
      tie(foot, knee, (rafter * (HALF / SLOPE)) / STAY, main ? 0.7 : 0.3);
      bobs.push({ n: knee, size: main ? 1.7 : 0.75 });
    }
    const ridge = ids[across / 2] ?? 0;
    if (main) tips.push(ridge);
    else bobs.push({ n: ridge, size: 0.7 });
    if (main) {
      for (const k of [2, 4, 6]) {
        bobs.push(
          { n: ids[WALL + k] ?? 0, size: 0.8 },
          { n: ids[across - WALL - k] ?? 0, size: 0.8 },
        );
      }
    }
    frame.push(ids);
  }

  // Along the nave: loose strings that only hold the frames together (no pull at rest).
  for (let s = 0; s + 1 < sections; s++) {
    const a = frame[s] ?? [];
    const b = frame[s + 1] ?? [];
    for (let i = 1; i < across; i++) {
      const j = Math.min(i, across - i);
      const strong = j === WALL || i === across / 2 || j === 5;
      const purlin = j > WALL && (j - WALL) % 2 === 0;
      tie(a[i] ?? 0, b[i] ?? 0, 0, strong ? 0.95 : purlin ? 0.5 : 0.3);
    }
    for (let i = 0; i < across; i++) {
      quads.push({
        n: [a[i] ?? 0, b[i] ?? 0, b[i + 1] ?? 0, a[i + 1] ?? 0],
        face: i >= WALL && i < across - WALL ? 'roof' : 'side',
      });
    }
  }

  // The two gables: strings straight down to the rafters, the door's pair stronger. The door is
  // the opening they leave, up to the ring.
  for (const s of [0, sections - 1]) {
    const ids = frame[s] ?? [];
    const z = FRONT - (s / BETWEEN) * BAY;
    const cols: number[][] = [];
    const levels = [0, 0.25, 0.5, 0.75, 1].map((f) => f * RING);
    for (let c = 0; c <= SLOPE * 2; c++) {
      const top = ids[WALL + c] ?? 0;
      const x = -HALF + (c / SLOPE) * HALF;
      const h = KNEE + (RIDGE - KNEE) * (1 - Math.abs(x) / HALF);
      if (c === 0 || c === SLOPE * 2) {
        // The corner columns are the frame itself.
        cols.push([]);
        continue;
      }
      const col = levels.map((l) => knot(x, l, z, l === 0));
      const mid = knot(x, (RING + h) / 2, z, false);
      col.push(mid, top);
      const door = c === 5 || c === 11;
      const over = c > 5 && c < 11;
      for (let k = 0; k + 1 < col.length; k++) {
        const len = Math.abs(at(p, (col[k] ?? 0) * 3 + 1) - at(p, (col[k + 1] ?? 0) * 3 + 1));
        const q = (0.05 + (col.length - k) * 0.012) / Math.max(len, 0.05);
        // The strings over the door hang too, but thin: the light goes through.
        tie(col[k] ?? 0, col[k + 1] ?? 0, q, door ? 1 : over && k < 4 ? 0.22 : 0.4);
      }
      if (door) bobs.push({ n: col[4] ?? 0, size: 1.1 });
      cols.push(col);
    }
    for (let c = 1; c < SLOPE * 2 - 1; c++) {
      for (let k = 1; k <= 5; k++) {
        tie(cols[c]?.[k] ?? 0, cols[c + 1]?.[k] ?? 0, 0, k === 4 ? 0.95 : 0.25);
      }
    }
  }

  const count = tied.length;
  const pos = new Float32Array(p);
  // Each knot's weight: what balances the vertical pull of its strings.
  const load = new Float32Array(count);
  for (let e = 0; e < pull.length; e++) {
    const a = at(edges, e * 2);
    const b = at(edges, e * 2 + 1);
    const f = at(pull, e) * (at(p, b * 3 + 1) - at(p, a * 3 + 1));
    load[a] = at(load, a) + f;
    load[b] = at(load, b) - f;
  }
  const lengths = new Float32Array(pull.length);
  for (let e = 0; e < lengths.length; e++) {
    const a = at(edges, e * 2) * 3;
    const b = at(edges, e * 2 + 1) * 3;
    lengths[e] = Math.hypot(
      at(pos, a) - at(pos, b),
      at(pos, a + 1) - at(pos, b + 1),
      at(pos, a + 2) - at(pos, b + 2),
    );
  }
  return {
    count,
    pos,
    prev: pos.slice(),
    rest: pos.slice(),
    plan: new Float32Array(plan),
    inv: new Float32Array(tied.map((t, i) => (t ? 0 : 1 / Math.max(0.012, at(load, i))))),
    edges: new Uint16Array(edges),
    lengths,
    weight: new Float32Array(thick),
    quads,
    bobs,
    tips,
  };
}

export interface Push {
  /** A ray from the eye through the pointer (unit direction), and how it moves the air (m/s2). */
  ox: number;
  oy: number;
  oz: number;
  dx: number;
  dy: number;
  dz: number;
  vx: number;
  vy: number;
  strength: number;
}

const STEP = 1 / 360;

/**
 * One frame of the strings: gravity, a slow draught, the visitor's hand in the air, and strings
 * that pull but never push. Small steps with one pass each keep them from stretching. `settle`
 * (0 to 1) stills the model as it turns to stone.
 */
export function stepNet(net: Net, dt: number, time: number, push: Push, settle: number): void {
  const { pos, prev, rest, inv, edges, lengths, count } = net;
  const steps = Math.min(9, Math.max(1, Math.round(dt / STEP)));
  const h2 = STEP * STEP;
  const keep = 1 - STEP * (0.3 + settle * 12);
  const reach = 0.6;
  for (let s = 0; s < steps; s++) {
    const t = time + s * STEP;
    for (let i = 0; i < count; i++) {
      if (at(inv, i) === 0) continue;
      const o = i * 3;
      const x = at(pos, o);
      const y = at(pos, o + 1);
      const z = at(pos, o + 2);
      // The draught: a slow breath down the nave, felt more low down, where the strings are free.
      const low = 1 - y / HEIGHT;
      let ax = (Math.sin(t * 0.5 + z * 0.45) + 0.55 * Math.sin(t * 1.07 + z * 0.9 + x)) * 0.2 * low;
      let ay = -9.8;
      let az = Math.sin(t * 0.41 + x * 0.5 + 2) * 0.05 * low;
      if (push.strength > 0.001) {
        const px = x - push.ox;
        const py = y - push.oy;
        const pz = z - push.oz;
        const along = px * push.dx + py * push.dy + pz * push.dz;
        const ex = px - along * push.dx;
        const ey = py - along * push.dy;
        const ez = pz - along * push.dz;
        const w = Math.exp(-(ex * ex + ey * ey + ez * ez) / (reach * reach)) * push.strength;
        ax += push.vx * w;
        ay += push.vy * w * 0.5;
        az -= Math.abs(push.vx) * w * 0.12;
      }
      pos[o] = x + (x - at(prev, o)) * keep + ax * h2;
      pos[o + 1] = y + (y - at(prev, o + 1)) * keep + ay * h2;
      pos[o + 2] = z + (z - at(prev, o + 2)) * keep + az * h2;
      prev[o] = x;
      prev[o + 1] = y;
      prev[o + 2] = z;
    }
    for (let e = 0; e < lengths.length; e++) {
      const i = at(edges, e * 2);
      const j = at(edges, e * 2 + 1);
      const wi = at(inv, i);
      const wj = at(inv, j);
      const w = wi + wj;
      if (w === 0) continue;
      const a = i * 3;
      const b = j * 3;
      const x = at(pos, b) - at(pos, a);
      const y = at(pos, b + 1) - at(pos, a + 1);
      const z = at(pos, b + 2) - at(pos, a + 2);
      const l = Math.sqrt(x * x + y * y + z * z);
      const over = l - at(lengths, e);
      // A string only pulls.
      if (over <= 0 || l === 0) continue;
      const k = over / (l * w);
      pos[a] = at(pos, a) + x * k * wi;
      pos[a + 1] = at(pos, a + 1) + y * k * wi;
      pos[a + 2] = at(pos, a + 2) + z * k * wi;
      pos[b] = at(pos, b) - x * k * wj;
      pos[b + 1] = at(pos, b + 1) - y * k * wj;
      pos[b + 2] = at(pos, b + 2) - z * k * wj;
    }
  }
  if (settle > 0) {
    const k = settle * settle * 0.12;
    for (let i = 0; i < pos.length; i++) {
      const d = (at(rest, i) - at(pos, i)) * k;
      pos[i] = at(pos, i) + d;
      prev[i] = at(prev, i) + d;
    }
  }
}
