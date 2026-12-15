/**
 * The tesseract the visitor falls through: posts along y and beams along x and z on a grid,
 * bundles of thin slats beside them and hair-thin lines of light, node blocks where posts and
 * beams cross, some of them open rooms (a floor, a desk, a shelf, a lamp). Its top is a flat
 * mouth at y = 0: one layer of beams and nodes round the shaft, the four nodes nearest it
 * framing the way in. Pure and seeded, so it is the same on every visit and testable.
 *
 * Three rules the prototype broke: nothing may cross the camera's path (src/scenes/the-fall/
 * path.ts, widened by how far the pointer can move the camera), nothing may stand between the
 * path and a memory, and nothing may cut through a memory itself.
 */
import { CAMERA_ROOM, COMPUTER, MEMORY_T, SHAFT, memoryAt, pathAt, type Point } from './path';

/** A box: centre and size. */
export type Box = readonly [x: number, y: number, z: number, sx: number, sy: number, sz: number];

export interface Lattice {
  posts: Box[];
  beamsX: Box[];
  beamsZ: Box[];
  /** Thin beams in bundles beside the big ones: the lattice's fine grain. */
  slats: Box[];
  /** Hair-thin lines of light along the three axes. */
  glints: Box[];
  /** Blocks where a post and a beam cross, nearest the shaft first. */
  nodes: Box[];
  /** Open rooms in some nodes, nearest the way first, each its boxes (Room). */
  rooms: Room[];
  /** How deep the lattice goes. */
  depth: number;
}

/** What a room's box is: lit wood, a shelf of books, or the lamp. */
export type Part = 'wood' | 'shelf' | 'lamp';
export interface Room {
  /** The room's own bounds (a node grown to a cell). */
  box: Box;
  parts: { box: Box; part: Part; tint: readonly [number, number, number] }[];
}

/** The grid's step: the plan's reference step. */
export const CELL = 10;
/** A room's side. */
export const ROOM = 7;

/** A stretch of space to keep clear: a segment with a radius. */
export interface Clear {
  a: Point;
  b: Point;
  r: number;
}

/** Room around each memory, and the line of sight to it. */
const MEMORY_ROOM = 6.5;
const SIGHT = 1.8;

/** Everything that must stay empty: the path, each line of sight, each memory. */
export function clearings(): Clear[] {
  // The way in from over the mouth (src/scenes/passage/pose.ts: E is 30 over it).
  const out: Clear[] = [{ a: { x: 0, y: 40, z: 0 }, b: { x: 0, y: 0, z: 0 }, r: CAMERA_ROOM }];
  const steps = 60;
  for (let i = 0; i < steps; i++) {
    out.push({ a: pathAt(i / steps), b: pathAt((i + 1) / steps), r: CAMERA_ROOM });
  }
  MEMORY_T.forEach((t, i) => {
    const m = memoryAt(i);
    out.push({ a: pathAt(t), b: m, r: SIGHT });
    out.push({ a: m, b: m, r: MEMORY_ROOM });
  });
  out.push({ a: pathAt(1), b: COMPUTER, r: SIGHT + 1 });
  out.push({ a: COMPUTER, b: COMPUTER, r: MEMORY_ROOM + 1 });
  return out;
}

const seeded = (seed: number): (() => number) => {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

/** Do two boxes overlap (grown by m)? */
export const overlaps = (a: Box, b: Box, m: number): boolean =>
  Math.abs(a[0] - b[0]) * 2 < a[3] + b[3] + m * 2 &&
  Math.abs(a[1] - b[1]) * 2 < a[4] + b[4] + m * 2 &&
  Math.abs(a[2] - b[2]) * 2 < a[5] + b[5] + m * 2;

/** Distance from a point to a box (0 inside it). */
export const toBox = (p: Point, b: Box): number =>
  Math.hypot(
    Math.max(0, Math.abs(p.x - b[0]) - b[3] / 2),
    Math.max(0, Math.abs(p.y - b[1]) - b[4] / 2),
    Math.max(0, Math.abs(p.z - b[2]) - b[5] / 2),
  );

/** Does a box reach into a clearing? Sampled every half unit along it. */
export const cuts = (b: Box, c: Clear): boolean => {
  const len = Math.hypot(c.b.x - c.a.x, c.b.y - c.a.y, c.b.z - c.a.z);
  const n = Math.max(1, Math.ceil(len / 0.5));
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const p = {
      x: c.a.x + (c.b.x - c.a.x) * k,
      y: c.a.y + (c.b.y - c.a.y) * k,
      z: c.a.z + (c.b.z - c.a.z) * k,
    };
    if (toBox(p, b) < c.r) return true;
  }
  return false;
};

const cache = new Map<boolean, Lattice>();

/** The lattice for a phone or a desktop, built once per page. */
export const latticeFor = (coarse: boolean): Lattice => {
  let l = cache.get(coarse);
  if (!l) cache.set(coarse, (l = createLattice(coarse)));
  return l;
};

/** A room facing the shaft's axis: open on that side. */
export function room(x: number, y: number, z: number, rnd: () => number): Room {
  const h = ROOM / 2;
  const t = 0.35;
  // The open side faces the axis: the back wall is on the far side.
  const alongX = Math.abs(x) >= Math.abs(z);
  const back = alongX ? Math.sign(x) || 1 : Math.sign(z) || 1;
  const wood = [0.42, 0.27, 0.16] as const;
  const dark = [0.2, 0.13, 0.08] as const;
  const at = (u: number, v: number, w: number, su: number, sv: number, sw: number): Box =>
    alongX ? [x + u * back, y + v, z + w, su, sv, sw] : [x + w, y + v, z + u * back, sw, sv, su];
  const deskW = 2.2 + rnd() * 0.8;
  const side = rnd() < 0.5 ? -1 : 1;
  return {
    box: [x, y, z, ROOM, ROOM, ROOM],
    parts: [
      { box: at(0, -h + t / 2, 0, ROOM, t, ROOM), part: 'wood', tint: wood },
      { box: at(0, h - t / 2, 0, ROOM, t, ROOM), part: 'wood', tint: dark },
      { box: at(h - t / 2, 0, 0, t, ROOM, ROOM), part: 'wood', tint: dark },
      { box: at(0, 0, -h + t / 2, ROOM, ROOM, t), part: 'wood', tint: dark },
      { box: at(0, 0, h - t / 2, ROOM, ROOM, t), part: 'wood', tint: dark },
      // A tall shelf of books against the back wall, a desk beside it, a lamp on the desk.
      { box: at(h - 0.9, -0.3, side * 1.3, 1.1, ROOM - 1.2, 3.2), part: 'shelf', tint: wood },
      { box: at(h - 1.6, -h + 1.3, -side * 1.6, 1.6, 0.18, deskW), part: 'wood', tint: wood },
      { box: at(h - 1.6, -h + 0.75, -side * 1.6, 1.4, 1.0, deskW - 0.4), part: 'wood', tint: dark },
      {
        box: at(h - 1.9, -h + 1.75, -side * (1.6 - deskW / 3), 0.35, 0.7, 0.35),
        part: 'lamp',
        tint: [1, 0.78, 0.5],
      },
    ],
  };
}

export function createLattice(coarse: boolean): Lattice {
  const span = 7;
  const depth = SHAFT + 40;
  const levels = Math.ceil(depth / CELL) + 1;
  const rnd = seeded(12345);
  const clear: Clear[] = clearings();
  // Only test the clearings whose bounds come near the box.
  const free = (b: Box): boolean =>
    !clear.some((c) => {
      const lo = (k: 'x' | 'y' | 'z'): number => Math.min(c.a[k], c.b[k]) - c.r;
      const hi = (k: 'x' | 'y' | 'z'): number => Math.max(c.a[k], c.b[k]) + c.r;
      if (b[0] + b[3] / 2 < lo('x') || b[0] - b[3] / 2 > hi('x')) return false;
      if (b[1] + b[4] / 2 < lo('y') || b[1] - b[4] / 2 > hi('y')) return false;
      if (b[2] + b[5] / 2 < lo('z') || b[2] - b[5] / 2 > hi('z')) return false;
      return cuts(b, c);
    });

  const grid: number[] = [];
  for (let i = -span; i <= span; i++) grid.push(i * CELL);
  const reach = CELL * span;

  const posts: Box[] = [];
  for (const x of grid) {
    for (const z of grid) {
      const th = 1.2 + rnd() * 1.6;
      const jx = (rnd() - 0.5) * 1.5;
      const jz = (rnd() - 0.5) * 1.5;
      // From the mouth down: nothing stands over it.
      const whole: Box = [x + jx, -(depth + 20) / 2, z + jz, th, depth + 20, th];
      if (free(whole)) {
        posts.push(whole);
        continue;
      }
      // Cut where a clearing passes, so the post runs above and below it.
      for (let y = 0; y > -depth - 20; y -= CELL) {
        const b: Box = [x + jx, y - CELL / 2, z + jz, th, CELL, th];
        if (free(b)) posts.push(b);
      }
    }
  }

  const beamsX: Box[] = [];
  const beamsZ: Box[] = [];
  const len = reach * 2 + 6;
  // The mouth: one flat layer of beams both ways at y = 0, cut round the shaft.
  for (const g of grid) {
    for (const along of ['x', 'z'] as const) {
      const b: Box = along === 'x' ? [0, 0, g, len, 1.6, 1.6] : [g, 0, 0, 1.6, 1.6, len];
      const list = along === 'x' ? beamsX : beamsZ;
      if (free(b)) list.push(b);
      else
        for (const c of grid) {
          const piece: Box = along === 'x' ? [c, 0, g, CELL, 1.6, 1.6] : [g, 0, c, 1.6, 1.6, CELL];
          if (free(piece)) list.push(piece);
        }
    }
  }
  /** Heights of the beams along x, one per level: where the nodes go. */
  const tiers: number[] = [0];
  for (let l = 0; l < levels; l++) {
    const y = -l * CELL - CELL / 2 + (rnd() - 0.5) * 3;
    tiers.push(y);
    for (const z of grid) {
      const skip = rnd() < 0.3;
      const th = 0.8 + rnd() * 2.2;
      const b: Box = [0, y, z + (rnd() - 0.5), len, th, th * (0.6 + rnd())];
      if (skip) continue;
      if (free(b)) beamsX.push(b);
      else {
        // Split where it meets a clearing: keep the cells that are free.
        for (const x of grid) {
          const piece: Box = [x, b[1], b[2], CELL, b[4], b[5]];
          if (free(piece)) beamsX.push(piece);
        }
      }
    }
    for (const x of grid) {
      const skip = rnd() < 0.3;
      const th = 0.8 + rnd() * 2.2;
      const b: Box = [x + (rnd() - 0.5), y + CELL / 3, 0, th * (0.6 + rnd()), th, len];
      if (skip) continue;
      if (free(b)) beamsZ.push(b);
      else {
        for (const z of grid) {
          const piece: Box = [b[0], b[1], z, b[3], b[4], CELL];
          if (free(piece)) beamsZ.push(piece);
        }
      }
    }
  }

  // Bundles of slats beside the beams, along x, y and z.
  const slats: Box[] = [];
  const bundles = coarse ? 380 : 760;
  for (let k = 0; k < bundles; k++) {
    const axis = Math.floor(rnd() * 3);
    const y = -rnd() * depth;
    const gx = grid[Math.floor(rnd() * grid.length)] ?? 0;
    const gz = grid[Math.floor(rnd() * grid.length)] ?? 0;
    const count = 2 + Math.floor(rnd() * 4);
    const l = CELL * (1 + Math.floor(rnd() * 4)) + rnd() * 4;
    const step = 0.5 + rnd() * 0.6;
    for (let c = 0; c < count; c++) {
      const w = 0.18 + rnd() * 0.45;
      const off = (c - count / 2) * step;
      const b: Box =
        axis === 0
          ? [gx + (rnd() - 0.5) * CELL, y + off, gz + 1.6, l, w, w * (1 + rnd())]
          : axis === 1
            ? [gx + 1.6 + off, y, gz + 1.6, w, l * 1.4, w]
            : [gx + 1.6, y + off, gz + (rnd() - 0.5) * CELL, w * (1 + rnd()), w, l];
      if (free(b)) slats.push(b);
    }
  }

  const glints: Box[] = [];
  const lines = coarse ? 200 : 420;
  for (let k = 0; k < lines; k++) {
    const axis = Math.floor(rnd() * 3);
    const x = (rnd() - 0.5) * 2 * reach;
    const z = (rnd() - 0.5) * 2 * reach;
    const y = -rnd() * depth;
    const l = 10 + rnd() * 60;
    const t = 0.03 + rnd() * 0.06;
    const b: Box =
      axis === 0 ? [x, y, z, l, t, t] : axis === 1 ? [x, y, z, t, l, t] : [x, y, z, t, t, l];
    if (free(b)) glints.push(b);
  }

  // Rooms: in nodes round the shaft, open towards it, and two by the center the fall ends at.
  const rooms: Room[] = [];
  const roomFree = (b: Box): boolean => free(b) && !rooms.some((r) => overlaps(r.box, b, 1));
  // First the ones in sight from the center, ahead along the diagonal (G).
  const want: [number, number, number][] = [
    [CELL * 2, -SHAFT, 0],
    [0, -SHAFT, CELL * 2],
    [CELL * 2, -SHAFT - CELL, CELL],
    [CELL, -SHAFT - CELL, CELL * 2],
    [-CELL, -SHAFT + CELL, 0],
  ];
  for (let l = 2; l < levels - 2; l += 2) {
    const y = -l * CELL;
    const k = Math.floor(rnd() * 4);
    const sides: [number, number][] = [
      [CELL, 0],
      [0, CELL],
      [-CELL, 0],
      [0, -CELL],
    ];
    const a = sides[k % 4] ?? [CELL, 0];
    const b = sides[(k + 2) % 4] ?? [-CELL, 0];
    want.push([a[0], y, a[1]], [b[0], y + CELL, b[1]]);
  }
  for (const [x, y, z] of want) {
    const r = room(x, y, z, rnd);
    if (roomFree(r.box)) rooms.push(r);
  }
  const inRoom = (b: Box): boolean => rooms.some((r) => overlaps(r.box, b, 0.2));
  const outside = (list: Box[]): Box[] => list.filter((b) => !inRoom(b));

  // Nodes where posts cross the beams along x, the mouth's first, then by distance to the axis.
  const nodes: Box[] = [];
  const near = (x: number, z: number): number => Math.hypot(x, z);
  for (const [t, y] of tiers.entries()) {
    for (const x of grid) {
      for (const z of grid) {
        const r = near(x, z);
        if (t === 0 ? r > 45 : rnd() > Math.max(0.12, 0.55 - r / 120)) continue;
        const s = t === 0 ? 3.4 : 2.4 + rnd() * 1.4;
        const b: Box = [x, y, z, s, s, s];
        if (free(b) && !inRoom(b)) nodes.push(b);
      }
    }
  }
  nodes.sort(
    (a, b) => near(a[0], a[2]) + Math.abs(a[1]) * 0.05 - (near(b[0], b[2]) + Math.abs(b[1]) * 0.05),
  );

  return {
    posts: outside(posts),
    beamsX: outside(beamsX),
    beamsZ: outside(beamsZ),
    slats: outside(slats),
    glints: outside(glints),
    nodes,
    rooms,
    depth,
  };
}
