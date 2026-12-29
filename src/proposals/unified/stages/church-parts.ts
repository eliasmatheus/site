/**
 * The church under the pointer: which piece it is on, where the load on that piece goes, and what
 * the drawing says about it (stages/structures.ts holds the frame itself and shows the answer).
 *
 * - The pick is a ray against each member's own box, not against the drawn mesh, with a margin on
 *   screen, so a thin purlin far away is as easy to hit as a column near by. It runs only while
 *   the visitor points.
 * - The way down is statics, not decoration: from the point touched, along the piece to the
 *   supports on either side of it, and so on until the rock. No forces are given: only the way.
 *
 * Owner: Opus.
 */
import * as THREE from 'three';
import type { world } from '../core/copy';
import type { LoadSegment } from './church-load';
import { FRAMES, H0, H1, HALF, ROCK, rafterY } from './church-plan';

type P = readonly [number, number, number];

/** A box between two points (see `Member` in stages/structures.ts). */
export interface PartBeam {
  a: P;
  b: P;
  w: number;
  d: number;
}
export interface PartMember {
  name: string;
  size: string;
  beams: PartBeam[];
}
export interface PartFooting {
  at: [number, number];
  /** Side, cm. */
  size: number;
  name: string;
}

/** What a piece is, for its words (core/copy.ts, world.pieces). */
export type PieceKind = keyof typeof world.pieces;

/** A piece of the structure, by its place in the list of members or of footings. */
export interface Piece {
  kind: 'member' | 'footing';
  i: number;
}

export interface Pick {
  piece: Piece;
  /** Where on it (world), on its axis. */
  at: THREE.Vector3;
}

/** One stretch of the way, and when it lights: 1 is the first. */
export interface WayStep extends LoadSegment {
  step: number;
}

export interface Way {
  steps: WayStep[];
  /** The footings it ends on, and the step that reaches the rock under each. */
  footings: Map<number, number>;
  /** The names of every piece on it. */
  names: Set<string>;
  last: number;
  /** Changes when the way itself does (not when only its start slides along the piece). */
  key: string;
}

const isColumn = (b: PartBeam): boolean => b.a[0] === b.b[0] && b.a[2] === b.b[2];

export function kindOf(name: string): PieceKind {
  const n = Number(name.replace(/\D/g, ''));
  if (name.startsWith('VB')) return 'groundBeam';
  if (name.startsWith('S')) return 'footing';
  if (name.startsWith('T')) return 'purlin';
  if (name.startsWith('L')) return 'slab';
  if (name.startsWith('P')) {
    if (n === 2 || n === 3) return 'gableColumn';
    if (n === 14 || n === 15) return 'archColumn';
    return n >= 17 ? 'chancelColumn' : 'column';
  }
  if (n <= 6) return 'rafter';
  if (n <= 8) return 'eavesBeam';
  if (n <= 10) return 'ringBeam';
  if (n === 11) return 'facadeBeam';
  return n === 12 ? 'archBeam' : 'chancelBeam';
}

export interface Parts {
  /** The piece under the ray, or near it on screen; `held` keeps an edge from flickering. */
  pick(ray: THREE.Ray, margin: number, held: Piece | null, far: number): Pick | null;
  wayFrom(p: Pick): Way;
}

export function createParts(all: readonly PartMember[], footings: readonly PartFooting[]): Parts {
  interface Solid {
    piece: Piece;
    a: THREE.Vector3;
    b: THREE.Vector3;
    matrix: THREE.Matrix4;
    inverse: THREE.Matrix4;
  }
  const solids: Solid[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion();
  const dir = new THREE.Vector3();
  const add = (piece: Piece, a: THREE.Vector3, b: THREE.Vector3, w: number, d: number): void => {
    dir.subVectors(b, a);
    const len = dir.length();
    q.setFromUnitVectors(up, dir.normalize());
    const m = new THREE.Matrix4().compose(
      a.clone().add(b).multiplyScalar(0.5),
      q,
      new THREE.Vector3(w, len, d),
    );
    solids.push({ piece, a, b, matrix: m, inverse: m.clone().invert() });
  };
  all.forEach((m, i) => {
    for (const bm of m.beams)
      add(
        { kind: 'member', i },
        new THREE.Vector3(...bm.a),
        new THREE.Vector3(...bm.b),
        bm.w,
        bm.d,
      );
  });
  footings.forEach((f, i) => {
    const at = (y: number): THREE.Vector3 => new THREE.Vector3(f.at[0], y, f.at[1]);
    add({ kind: 'footing', i }, at(ROCK), at(ROCK + H0 + H1), f.size / 100, f.size / 100);
  });

  const unit = new THREE.Box3(
    new THREE.Vector3(-0.5, -0.5, -0.5),
    new THREE.Vector3(0.5, 0.5, 0.5),
  );
  const local = new THREE.Ray();
  const hit = new THREE.Vector3();
  const touched = new THREE.Vector3();
  const onRay = new THREE.Vector3();
  const onAxis = new THREE.Vector3();
  const same = (x: Piece, y: Piece | null): boolean => !!y && x.kind === y.kind && x.i === y.i;

  const columns = all.flatMap((m, i) => {
    const b = m.beams[0];
    return b && isColumn(b) ? [{ i, name: m.name, x: b.a[0], z: b.a[2], top: b.b[1] }] : [];
  });
  type Column = (typeof columns)[number];

  /**
   * The supports on either side of a point along a beam: of `list` (places along it), the last one
   * before `at` and the first one after. At a support (within 40 cm), that one alone.
   */
  const around = <T>(list: readonly T[], place: (t: T) => number, at: number): T[] => {
    const on = list.find((t) => Math.abs(place(t) - at) < 0.4);
    if (on !== undefined) return [on];
    let before: T | undefined;
    let after: T | undefined;
    for (const t of list) {
      const x = place(t);
      if (x < at && (before === undefined || x > place(before))) before = t;
      if (x > at && (after === undefined || x < place(after))) after = t;
    }
    return [before, after].filter((t): t is T => t !== undefined);
  };

  return {
    pick(ray, margin, held, far) {
      let exact: Solid | null = null;
      let exactT = far;
      let near: Solid | null = null;
      let nearMiss = Infinity;
      for (const s of solids) {
        local.copy(ray).applyMatrix4(s.inverse);
        if (local.intersectBox(unit, hit)) {
          // The box's own space is stretched: the distance is measured back in the world.
          const t = hit.applyMatrix4(s.matrix).distanceTo(ray.origin);
          if (t < exactT) {
            exactT = t;
            exact = s;
            touched.copy(hit);
          }
          continue;
        }
        const d = Math.sqrt(ray.distanceSqToSegment(s.a, s.b, onRay, onAxis));
        const t = onRay.distanceTo(ray.origin);
        if (t > far || t < 1) continue;
        const miss = d / t;
        if (miss < margin * (same(s.piece, held) ? 1.5 : 1) && miss < nearMiss) {
          nearMiss = miss;
          near = s;
        }
      }
      const best = exact ?? near;
      if (!best) return null;
      ray.distanceSqToSegment(best.a, best.b, onRay, onAxis);
      // A slab is a plane, not a line: the point touched, not the nearest on its axis.
      if (best === exact && best.piece.kind === 'member' && all[best.piece.i]?.name === 'L1')
        onAxis.set(touched.x, best.a.y, touched.z);
      return { piece: best.piece, at: onAxis.clone() };
    },

    wayFrom({ piece, at }) {
      const steps: WayStep[] = [];
      const reached = new Map<number, number>();
      const names = new Set<string>();
      let last = 0;
      const line = (from: THREE.Vector3, to: THREE.Vector3, step: number, cover?: number): void => {
        if (from.distanceToSquared(to) < 1e-4) return;
        steps.push({ from, to, step, ...(cover === undefined ? {} : { cover }) });
        last = Math.max(last, step);
      };
      const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
      /** Into the rock under a footing. */
      const ground = (i: number, step: number, from = ROCK + H0 + H1): void => {
        const f = footings[i];
        if (!f || reached.has(i)) return;
        reached.set(i, step);
        names.add(f.name);
        line(v(f.at[0], from, f.at[1]), v(f.at[0], ROCK, f.at[1]), step, 0.9);
      };
      const footingAt = (x: number, z: number): number =>
        footings.findIndex((f) => f.at[0] === x && f.at[1] === z);
      const down = (c: Column, y: number, step: number): void => {
        const f = footingAt(c.x, c.z);
        if (names.has(c.name)) return;
        names.add(c.name);
        line(v(c.x, y, c.z), v(c.x, ROCK + H0 + H1, c.z), step);
        if (f >= 0) ground(f, step + 1);
      };
      /** Along a level beam (across the nave, `x`, or along it, `z`) to the columns by the point. */
      const along = (b: PartBeam, from: THREE.Vector3, step: number): void => {
        const across = Math.abs(b.b[0] - b.a[0]) > Math.abs(b.b[2] - b.a[2]);
        const y = b.a[1];
        const lo = across ? Math.min(b.a[0], b.b[0]) : Math.min(b.a[2], b.b[2]);
        const hi = across ? Math.max(b.a[0], b.b[0]) : Math.max(b.a[2], b.b[2]);
        const place = (c: Column): number => (across ? c.x : c.z);
        const under = columns.filter(
          (c) =>
            Math.abs(across ? c.z - b.a[2] : c.x - b.a[0]) < 0.45 &&
            place(c) > lo - 0.4 &&
            place(c) < hi + 0.4 &&
            c.top > y - 0.4,
        );
        for (const c of around(under, place, across ? from.x : from.z)) {
          line(from, v(c.x, y, c.z), step);
          // A ground beam rests on the footings themselves: its load never climbs a column.
          if (y < ROCK + H0 + H1 + 0.1) ground(footingAt(c.x, c.z), step + 1, y);
          else down(c, y, step + 1);
        }
      };
      /** Down the slopes of a portal frame to the columns on either side of the point. */
      const slopes = (z: number, x: number, step: number): void => {
        const f = FRAMES.indexOf(z);
        names.add(`V${f + 1}`);
        const start = v(x, rafterY(x), z);
        for (const c of around(
          columns.filter((k) => k.z === z),
          (k) => k.x,
          x,
        )) {
          const foot = v(c.x, rafterY(c.x), z);
          if (Math.sign(c.x) !== Math.sign(x) && Math.abs(x) > 0.05) {
            const ridge = v(0, rafterY(0), z);
            line(start, ridge, step);
            line(ridge, foot, step + 1);
            down(c, foot.y, step + 2);
          } else {
            line(start, foot, step);
            down(c, foot.y, step + 1);
          }
        }
      };

      if (piece.kind === 'footing') {
        ground(piece.i, 1);
      } else {
        const m = all[piece.i];
        const b = m?.beams[0];
        if (m && b) {
          const kind = kindOf(m.name);
          const column = columns.find((c) => c.i === piece.i);
          if (column) down(column, Math.max(at.y, ROCK + H0 + H1 + 0.1), 1);
          else if (kind === 'rafter') slopes(b.a[2], THREE.MathUtils.clamp(at.x, -HALF, HALF), 1);
          else if (kind === 'purlin') {
            names.add(m.name);
            for (const z of around(FRAMES, (f) => f, at.z)) {
              line(at, v(b.a[0], b.a[1], z), 1);
              // Off the purlin, down into the frame it rests on.
              slopes(z, b.a[0], 2);
            }
          } else if (kind === 'slab') {
            names.add(m.name);
            // To the four beams around it, each at the point facing the one touched.
            for (const edge of all.filter((e) => /^V1[2-5]$/.test(e.name))) {
              const e = edge.beams[0];
              if (!e) continue;
              names.add(edge.name);
              const p =
                Math.abs(e.b[0] - e.a[0]) > 1 ? v(at.x, e.a[1], e.a[2]) : v(e.a[0], e.a[1], at.z);
              line(at, p, 1);
              along(e, p, 2);
            }
          } else {
            names.add(m.name);
            along(b, at, 1);
          }
        }
      }
      const key = `${piece.kind}${piece.i}:${[...names].join()}`;
      return { steps, footings: reached, names, last, key };
    },
  };
}
