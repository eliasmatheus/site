/**
 * What the church answers when it is pointed at (Elias, 2026-12-29: what the pointer does must mean
 * something): the piece lights up, the drawing says what it is and what it does, and the load on it
 * runs in the trip's orange down to the rock. The way to read a structure, which was his job.
 *
 * - Mouse: over a piece, while it moves; at rest the answer stays long enough to be read, then goes.
 *   A mouse that was already still when the church came under it asks for nothing.
 * - Finger: a short tap on a piece; a swipe only scrolls.
 * - Keyboard: L walks a few pieces, one press at a time (stages/load-keys.ts).
 * - prefers-reduced-motion: the whole way at once, standing still.
 *
 * The note is lettered like the drawing's tags, never a card, and keeps clear of the words, the
 * interface and him. With nobody pointing, nothing here is drawn.
 *
 * Owner: Opus.
 */
import * as THREE from 'three';
import { world } from '../core/copy';
import { lang } from '../core/lang';
import type { PointerField } from '../core/pointer';
import { createLoadLine } from './church-load';
import {
  createParts,
  kindOf,
  type PartFooting,
  type PartMember,
  type Pick,
  type Piece,
  type Way,
} from './church-parts';
import { FRAMES, H0, H1, ROCK, Z6 } from './church-plan';
import { createLoadKeys } from './load-keys';

/** On screen, CSS px from the top left. */
interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Only the visitor's camera sees this layer: the sea does not mirror what is on it. */
const NOTE_LAYER = 1;
/** The longest way: a slab, by its four beams, to four footings. */
const MAX_STEPS = 32;
const MAX_FOOTINGS = 6;

const PIECE_VERTEX = /* glsl */ `
attribute float aStep;
varying vec2 vUv;
varying float vStep;
void main() {
  vUv = uv;
  vStep = aStep;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`;

const PIECE_FRAGMENT = /* glsl */ `
uniform float uOn, uFill, uEdge;
varying vec2 vUv;
varying float vStep;
void main() {
  // Step 0 is the piece itself, in the drawing's ink; the others are footings the load reaches.
  float here = vStep < 0.5 ? 1.0 : clamp(uFill - vStep + 0.4, 0.0, 1.0);
  vec2 e = min(vUv, 1.0 - vUv) / max(fwidth(vUv) * 1.6, vec2(1e-5));
  float edge = (1.0 - smoothstep(0.0, 1.0, min(e.x, e.y))) * uEdge;
  vec3 ink = vStep < 0.5 ? vec3(0.62, 0.86, 1.1) : vec3(1.5, 0.3, 0.03);
  gl_FragColor = vec4(ink * (0.2 + 1.1 * edge) * here * uOn, 1.0);
}`;

const FONT = '"JetBrains Mono Variable", ui-monospace, monospace';
const RES = 2;
const NOTE_W = 380;
const NOTE_H = 78;

/** Breaks a sentence into lines of at most `max` characters. */
function wrap(text: string, max: number): string[] {
  const out: string[] = [];
  for (const word of text.split(' ')) {
    const line = out[out.length - 1];
    if (line !== undefined && line.length + word.length < max)
      out[out.length - 1] = `${line} ${word}`;
    else out.push(word);
  }
  return out;
}

const cross = (a: Rect, b: Rect): number =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

export interface Answer {
  group: THREE.Group;
  /** 0 to 1: how much of it shows. The church's own load line steps back for it. */
  readonly on: number;
  /** The pieces on the way, whose tags show. The one pointed at has the note instead. */
  readonly names: ReadonlySet<string> | null;
  readonly piece: string;
  /** Does the note cover this point (CSS px)? */
  covers(x: number, y: number): boolean;
  update(o: {
    pointer: PointerField;
    camera: THREE.PerspectiveCamera;
    body: THREE.Vector3;
    dt: number;
    /** Speed of the flight (scroll per second). */
    speed: number;
    /** The frame is there to be read. */
    readable: boolean;
    reduced: boolean;
  }): void;
  dispose(): void;
}

export function createAnswer(all: readonly PartMember[], footings: readonly PartFooting[]): Answer {
  const parts = createParts(all, footings);
  const group = new THREE.Group();
  group.visible = false;

  const uniforms = { uLoadOn: { value: 0 }, uLoadFill: { value: 0 }, uTime: { value: 0 } };
  const line = createLoadLine(MAX_STEPS, uniforms);
  group.add(line.mesh);
  const loads = new Float32Array(MAX_STEPS);

  // The piece itself, and the footings its load reaches.
  const pieceMaterial = (edge: number): THREE.ShaderMaterial =>
    new THREE.ShaderMaterial({
      vertexShader: PIECE_VERTEX,
      fragmentShader: PIECE_FRAGMENT,
      uniforms: { uOn: uniforms.uLoadOn, uFill: uniforms.uLoadFill, uEdge: { value: edge } },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
  const lit = (geo: THREE.BufferGeometry, edge: number): THREE.InstancedMesh => {
    geo.setAttribute(
      'aStep',
      new THREE.InstancedBufferAttribute(new Float32Array(MAX_FOOTINGS), 1),
    );
    const mesh = new THREE.InstancedMesh(geo, pieceMaterial(edge), MAX_FOOTINGS);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    // The sea mirrors the load's light, not the piece's outline: half the draws.
    mesh.layers.set(NOTE_LAYER);
    group.add(mesh);
    return mesh;
  };
  const boxes = lit(new THREE.BoxGeometry(1, 1, 1), 1);
  const chamfer = new THREE.CylinderGeometry(0.2 * Math.SQRT2, 0.5 * Math.SQRT2, 1, 4, 1);
  chamfer.rotateY(Math.PI / 4);
  const tops = lit(chamfer, 0);

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0);
  /** Drawn this much (m) outside the concrete, so the two never fight for the same depth. */
  const SKIN = 0.03;
  const place = (mesh: THREE.InstancedMesh, i: number, step: number): void => {
    mesh.setMatrixAt(i, m);
    (mesh.geometry.getAttribute('aStep') as THREE.BufferAttribute).setX(i, step);
  };
  const light = (piece: Piece, way: Way): void => {
    let box = 0;
    let top = 0;
    const footing = (i: number, step: number): void => {
      const f = footings[i];
      if (!f || box >= MAX_FOOTINGS || top >= MAX_FOOTINGS) return;
      const s = f.size / 100 + SKIN;
      q.identity();
      m.compose(a.set(f.at[0], ROCK + H0 / 2, f.at[1]), q, sc.set(s, H0 + SKIN, s));
      place(boxes, box++, step);
      m.compose(a.set(f.at[0], ROCK + H0 + H1 / 2, f.at[1]), q, sc.set(s, H1 + SKIN, s));
      place(tops, top++, step);
    };
    if (piece.kind === 'footing') footing(piece.i, 0);
    else
      for (const bm of all[piece.i]?.beams ?? []) {
        a.set(...bm.a);
        b.set(...bm.b);
        dir.subVectors(b, a);
        const len = dir.length();
        q.setFromUnitVectors(Y, dir.normalize());
        m.compose(a.add(b).multiplyScalar(0.5), q, sc.set(bm.w + SKIN, len + SKIN, bm.d + SKIN));
        place(boxes, box++, 0);
      }
    for (const [i, step] of way.footings)
      if (piece.kind !== 'footing' || i !== piece.i) footing(i, step);
    for (const [mesh, n] of [
      [boxes, box],
      [tops, top],
    ] as const) {
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
      (mesh.geometry.getAttribute('aStep') as THREE.BufferAttribute).needsUpdate = true;
    }
  };

  // The note: the piece's name and section as on its tag, what it is called, and what it does.
  const canvas = document.createElement('canvas');
  canvas.width = NOTE_W * RES;
  canvas.height = NOTE_H * RES;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  const note = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      opacity: 0,
      fog: false,
    }),
  );
  note.center.set(0, 1);
  note.renderOrder = 9;
  note.layers.set(NOTE_LAYER);
  // The hairline from the note to the point touched.
  const leaderGeo = new THREE.BufferGeometry();
  const leaderAt = new THREE.BufferAttribute(new Float32Array(6), 3);
  leaderGeo.setAttribute('position', leaderAt);
  const leader = new THREE.Line(
    leaderGeo,
    new THREE.LineBasicMaterial({
      color: 0xe7f6ff,
      transparent: true,
      opacity: 0,
      depthTest: false,
      depthWrite: false,
      fog: false,
    }),
  );
  leader.frustumCulled = false;
  leader.renderOrder = 9;
  leader.layers.set(NOTE_LAYER);
  group.add(note, leader);

  const rect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  let lettered = '';
  let words = '';
  const letter = (piece: Piece): void => {
    const p = piece.kind === 'member' ? all[piece.i] : footings[piece.i];
    if (!p) return;
    const l = lang();
    if (lettered === `${p.name}${l}`) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    lettered = `${p.name}${l}`;
    const size = typeof p.size === 'number' ? `${p.size}×${p.size}` : p.size;
    const said = world.pieces[kindOf(p.name)];
    words = `${p.name}, ${size}. ${said.name[l]}. ${said.does[l]}`;
    ctx.setTransform(RES, 0, 0, RES, 0, 0);
    ctx.clearRect(0, 0, NOTE_W, NOTE_H);
    ctx.textBaseline = 'alphabetic';
    const pad = 10;
    const rows = wrap(said.does[l], innerWidth < 768 ? 38 : 44);
    // A soft shade behind the words, with no edge: the drawing goes on around it.
    ctx.shadowColor = 'rgba(3, 8, 14, 0.85)';
    ctx.shadowBlur = 16 * RES;
    ctx.shadowOffsetX = NOTE_W * RES;
    ctx.fillStyle = '#000';
    ctx.font = `600 13px ${FONT}`;
    const wide = Math.max(...rows.map((row) => ctx.measureText(row).width));
    ctx.fillRect(pad + 6 - NOTE_W, 16, wide - 12, 20 + rows.length * 18);
    ctx.shadowOffsetX = 0;
    // Twice: the first pass lays the dark halo that keeps it readable over lines and bricks.
    for (const halo of [true, false]) {
      ctx.shadowColor = halo ? 'rgba(3, 8, 14, 1)' : 'transparent';
      ctx.shadowBlur = halo ? 14 * RES : 0;
      for (let pass = halo ? 3 : 1; pass > 0; pass--) {
        let x = pad;
        ctx.font = `600 15px ${FONT}`;
        for (const [text, color] of [
          [p.name, '#ff9b6b'],
          [size, '#e7f6ff'],
          [said.name[l], '#e7f6ff'],
        ] as const) {
          ctx.fillStyle = color;
          ctx.fillText(text, x, 22);
          x += ctx.measureText(text).width + 11;
        }
        rect.w = x - 11;
        ctx.font = `500 13px ${FONT}`;
        ctx.fillStyle = '#e7f6ff';
        rows.forEach((row, i) => {
          ctx.fillText(row, pad, 46 + i * 18);
          rect.w = Math.max(rect.w, pad + ctx.measureText(row).width);
        });
      }
    }
    ctx.strokeStyle = 'rgba(231, 246, 255, 0.75)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad, 29.5);
    ctx.lineTo(rect.w, 29.5);
    ctx.stroke();
    rect.w += pad;
    rect.h = 38 + rows.length * 18;
    texture.needsUpdate = true;
  };

  /** What the note must not cover: the words, the interface (their places on screen, now). */
  let taken: Rect[] = [];
  let takenAge = Infinity;
  let copyRects: Rect[] = [];
  const survey = (): void => {
    const root = document.querySelector('[data-lx]');
    if (!root) return;
    const read = (sel: string): Rect[] =>
      [...root.querySelectorAll(sel)].flatMap((el) => {
        const r = el.getBoundingClientRect();
        return r.width && r.height
          ? [{ x: r.x - 12, y: r.y - 10, w: r.width + 24, h: r.height + 20 }]
          : [];
      });
    copyRects = read('[data-stop].on > *, [data-caption].on');
    taken = [
      ...copyRects,
      ...read('header > *, .chapters li, [data-stamp], .foot-lang, [data-fix], [data-again]'),
    ];
  };

  const ndc = new THREE.Vector3();
  const toScreen = (p: THREE.Vector3, camera: THREE.Camera): THREE.Vector2 => {
    ndc.copy(p).project(camera);
    return new THREE.Vector2(((ndc.x + 1) / 2) * innerWidth, ((1 - ndc.y) / 2) * innerHeight);
  };
  /** Where on screen he is. */
  const him = (body: THREE.Vector3, camera: THREE.PerspectiveCamera): Rect => {
    const c = toScreen(body, camera);
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    const r = (1.15 / Math.max(1, body.distanceTo(camera.position)) / tan) * (innerHeight / 2);
    return { x: c.x - r, y: c.y - r, w: r * 2, h: r * 2 };
  };
  /** The upright stretches of the way (the columns): the note stands beside them, not on them. */
  const uprights = (w: Way, camera: THREE.Camera): Rect[] =>
    w.steps.flatMap(({ from, to }) => {
      if (Math.abs(from.y - to.y) < 2 || Math.abs(from.x - to.x) > 0.1) return [];
      const top = toScreen(from, camera);
      const foot = toScreen(to, camera);
      return [{ x: top.x - 10, y: top.y, w: 20, h: Math.max(0, foot.y - top.y) }];
    });
  let side = 0;
  /** Beside the point: the first side where it covers nothing, starting from the one it is on. */
  const settle = (at: THREE.Vector2, avoid: readonly Rect[]): void => {
    let best = Infinity;
    const from = side;
    const sides = [
      [1, -1],
      [-1, -1],
      [1, 1],
      [-1, 1],
    ] as const;
    for (let n = 0; n < 12; n++) {
      const i = (from + n) % 12;
      const [sx, sy] = sides[i % 4] ?? [1, -1];
      const gap = 26 + 58 * Math.floor(i / 4);
      const x = THREE.MathUtils.clamp(
        at.x + (sx > 0 ? gap : -gap - rect.w),
        12,
        Math.max(12, innerWidth - rect.w - 12),
      );
      const y = THREE.MathUtils.clamp(
        at.y + (sy > 0 ? gap : -gap - rect.h),
        12,
        Math.max(12, innerHeight - rect.h - 12),
      );
      const tryAt: Rect = { x, y, w: rect.w, h: rect.h };
      let cost = cross(tryAt, { x: at.x - 14, y: at.y - 14, w: 28, h: 28 });
      for (const r of avoid) cost += cross(tryAt, r);
      if (cost < best - 1) {
        best = cost;
        side = i;
        rect.x = x;
        rect.y = y;
      }
      if (best < 1) break;
    }
  };

  const keys = createLoadKeys(6);
  /** The pieces the L key walks: from the ridge down to a footing, then the chancel's slab. */
  const named = (name: string, at: THREE.Vector3): Pick => ({
    piece: name.startsWith('S')
      ? { kind: 'footing', i: footings.findIndex((f) => f.name === name) }
      : { kind: 'member', i: all.findIndex((x) => x.name === name) },
    at,
  });
  const z4 = FRAMES[3] ?? -70;
  const middle = (name: string): THREE.Vector3 => {
    const bm = all.find((x) => x.name === name)?.beams[0];
    return bm
      ? a
          .set(...bm.a)
          .add(b.set(...bm.b))
          .multiplyScalar(0.5)
          .clone()
      : a.clone();
  };
  const keyed: readonly Pick[] = [
    named('T3', middle('T3').setZ(z4 + 3)),
    named('V4', middle('V4')),
    named('P9', middle('P9')),
    named(
      'S9',
      new THREE.Vector3(footings[8]?.at[0] ?? 0, ROCK + H0 + H1, footings[8]?.at[1] ?? 0),
    ),
    named('VB10', middle('VB10')),
    named('L1', middle('L1').setZ(Z6 - 3)),
  ];
  let keyShown = -1;

  let clock = 0;
  let shown: Pick | null = null;
  let way: Way | null = null;
  let until = 0;
  let fill = 0;
  /** A new piece: its note starts on the side away from the middle of the church. */
  let outward = false;
  let on = 0;
  let calm = true;
  const drawn = new THREE.Vector3();
  const show = (p: Pick): void => {
    const next = parts.wayFrom(p);
    const fresh = next.key !== way?.key;
    // Along the same piece only the start slides; the light keeps the place it has reached.
    if (!fresh && shown && drawn.distanceToSquared(p.at) < 0.01) return;
    if (fresh) {
      fill = 0;
      outward = true;
      light(p.piece, next);
    }
    shown = p;
    way = next;
    drawn.copy(p.at);
    line.setSegments(next.steps);
    loads.fill(0);
    next.steps.forEach((s, i) => (loads[i] = s.step));
    line.setLoads(loads);
    letter(p.piece);
  };
  const depth = 4;
  const toBody = new THREE.Vector3();

  return {
    group,
    get on() {
      return on;
    },
    get names() {
      return on > 0.3 && way ? way.names : null;
    },
    get piece() {
      const p = shown?.piece;
      return on > 0.05 && p ? ((p.kind === 'member' ? all : footings)[p.i]?.name ?? '') : '';
    },
    covers: (x, y) =>
      on > 0.05 &&
      x > rect.x - 70 &&
      x < rect.x + rect.w &&
      y > rect.y - 8 &&
      y < rect.y + rect.h + 16,
    dispose() {
      keys.dispose();
    },
    update({ pointer, camera, body, dt, speed, readable, reduced }) {
      clock += dt;
      camera.layers.enable(NOTE_LAYER);
      keys.active = readable;
      const tan = Math.tan((camera.fov * Math.PI) / 360);
      const narrow = innerWidth < 768;
      takenAge += dt;
      if ((pointer.pick || shown) && takenAge > 0.2) {
        survey();
        takenAge = 0;
      }
      if (readable && pointer.pick) {
        const px = ((pointer.ndc.x + 1) / 2) * innerWidth;
        const py = ((1 - pointer.ndc.y) / 2) * innerHeight;
        const reading = copyRects.some(
          (r) => px > r.x && px < r.x + r.w && py > r.y && py < r.y + r.h,
        );
        // He is in front of what is behind him.
        const t = toBody.subVectors(body, pointer.ray.origin).dot(pointer.ray.direction);
        const far = pointer.ray.distanceToPoint(body) < 0.8 ? t : 70;
        const margin = ((narrow ? 20 : 11) / innerHeight) * 2 * tan;
        const p = reading ? null : parts.pick(pointer.ray, margin, shown?.piece ?? null, far);
        if (p) {
          keys.clear();
          keyShown = -1;
          show(p);
          until = clock + 6;
        } else if (keyShown < 0) until = Math.min(until, clock + 0.3);
      }
      const key = keyed[keys.choice];
      if (key && keys.choice !== keyShown) {
        show(key);
        keyShown = keys.choice;
        until = Infinity;
        const say = document.querySelector('[data-announce]');
        if (say) say.textContent = words;
      }
      // The flight moving on takes the answer with it, unless the hand asks again.
      calm = Math.abs(speed) < 0.004;
      if (!calm && keyShown < 0) until = Math.min(until, clock + 0.9);
      const want = shown !== null && readable && clock < until;
      on = reduced ? (want ? 1 : 0) : on + ((want ? 1 : 0) - on) * (1 - Math.exp(-dt * 9));
      if (!want && on < 0.01) {
        on = 0;
        shown = null;
        way = null;
        keyShown = -1;
      }
      group.visible = on > 0;
      uniforms.uLoadOn.value = on;
      if (!shown || !way) return;
      const end = way.last + 1;
      fill = reduced ? end : Math.min(end, fill + dt * 3.6);
      uniforms.uLoadFill.value = fill;
      uniforms.uTime.value = reduced ? 0 : clock;

      // The note, a constant size on screen, on a plane just in front of the camera.
      letter(shown.piece);
      const point = toScreen(shown.at, camera);
      const behind = ndc.z > 1;
      if (outward) {
        outward = false;
        side = point.x < toScreen(a.set(0, shown.at.y, shown.at.z), camera).x - 8 ? 1 : 0;
      }
      settle(point, [...taken, him(body, camera), ...uprights(way, camera)]);
      const perPx = (2 * depth * tan) / innerHeight;
      const onPlane = (x: number, y: number, out: THREE.Vector3): THREE.Vector3 =>
        out
          .set((x - innerWidth / 2) * perPx, (innerHeight / 2 - y) * perPx, -depth)
          .applyMatrix4(camera.matrixWorld);
      onPlane(rect.x, rect.y, note.position);
      note.scale.set(NOTE_W * perPx, NOTE_H * perPx, 1);
      // From the note's nearest side: under it, over it, or the end of its own hairline.
      const left = point.x > rect.x + rect.w / 2;
      const under = point.y > rect.y + rect.h;
      if (under || point.y < rect.y)
        onPlane(
          THREE.MathUtils.clamp(point.x, rect.x + 10, rect.x + rect.w - 10),
          under ? rect.y + rect.h : rect.y + 4,
          a,
        );
      else onPlane(rect.x + (left ? rect.w - 10 : 10), rect.y + 29.5, a);
      onPlane(point.x, point.y, b);
      leaderAt.setXYZ(0, a.x, a.y, a.z);
      leaderAt.setXYZ(1, b.x, b.y, b.z);
      leaderAt.needsUpdate = true;
      note.visible = leader.visible = !behind;
      note.material.opacity = on;
      (leader.material as THREE.LineBasicMaterial).opacity = on * 0.6;
    },
  };
}
