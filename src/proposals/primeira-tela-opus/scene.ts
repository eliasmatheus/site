/**
 * "As it hangs, so it stands." Two worlds share one waterline. Above it, the hanging model: strings
 * and weights. Below it, the same knots turned over: the building that the strings were computing.
 *
 * The one below is the mirror image of the one above, point by point, so drawing it from the
 * visitor's own camera is exactly what a mirror would show. The water draws whichever world is on
 * its other side, bent by its ripples. That is why the passage needs no cut: the camera goes down
 * through the surface and the reflection is simply where it now is.
 */
import * as THREE from 'three';
import {
  BACK,
  BAY,
  BAYS,
  DOOR,
  FRONT,
  HALF,
  HEIGHT,
  KNEE,
  PLUMB,
  RIDGE,
  RING,
  SCALE,
  createNet,
  stepNet,
  type Push,
} from './net';
import { BASIN, BASIN_Z, GRID, createBasin } from './water';
import { LIGHT } from './light';

export interface Options {
  canvas: HTMLCanvasElement;
  mobile: boolean;
  /** Captures: fixed clock, driven from outside. */
  manual: boolean;
}

export interface Opening {
  /** Where the visitor is on the passage, 0 (the first screen) to 1 (at the door). */
  setProgress(p: number): void;
  pointer(x: number, y: number, down: boolean): void;
  leave(): void;
  resize(): void;
  /** Fewer pixels, for a device that cannot keep up. False when there is nothing left to give. */
  lighter(): boolean;
  frame(dt: number): void;
  dispose(): void;
}

const TEX_W = 64;

const NOISE = /* glsl */ `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
}
`;

const KNOT = /* glsl */ `
uniform highp sampler2D uKnots;
uniform float uFlip;
vec3 knotAt(float i) {
  vec3 p = texelFetch(uKnots, ivec2(int(mod(i, ${TEX_W}.)), int(floor(i / ${TEX_W}.))), 0).xyz;
  return vec3(p.x, p.y * uFlip, p.z);
}
`;

const lerp = THREE.MathUtils.lerp;
const ease = (a: number, b: number, x: number): number => THREE.MathUtils.smootherstep(x, a, b);

export function createOpening(o: Options): Opening {
  const renderer = new THREE.WebGLRenderer({
    canvas: o.canvas,
    antialias: false,
    alpha: false,
    stencil: false,
    depth: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: o.manual,
  });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.autoClear = false;
  let dpr = Math.min(devicePixelRatio || 1, o.mobile ? 2 : 1.5);

  const net = createNet();
  const basin = createBasin(renderer);

  const rows = Math.ceil(net.count / TEX_W);
  const knotData = new Float32Array(TEX_W * rows * 4);
  const knots = new THREE.DataTexture(knotData, TEX_W, rows, THREE.RGBAFormat, THREE.FloatType);
  const sendKnots = (): void => {
    for (let i = 0; i < net.count; i++) {
      knotData[i * 4] = net.pos[i * 3] ?? 0;
      knotData[i * 4 + 1] = net.pos[i * 3 + 1] ?? 0;
      knotData[i * 4 + 2] = net.pos[i * 3 + 2] ?? 0;
    }
    knots.needsUpdate = true;
  };

  const restData = new Float32Array(TEX_W * rows * 4);
  for (let i = 0; i < net.count; i++) {
    restData.set([net.rest[i * 3] ?? 0, net.rest[i * 3 + 1] ?? 0, net.rest[i * 3 + 2] ?? 0], i * 4);
  }
  const restTex = new THREE.DataTexture(restData, TEX_W, rows, THREE.RGBAFormat, THREE.FloatType);
  restTex.needsUpdate = true;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 400);
  const shared = {
    uTime: { value: 0 },
    uIn: { value: 0 },
    uKnots: { value: knots },
    uRes: { value: new THREE.Vector2(1, 1) },
    uSet: { value: 0 },
    uBack: { value: 0 },
  };

  const above = new THREE.Scene();
  const below = new THREE.Scene();
  const inverse = { value: new THREE.Matrix4() };
  const air = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: { ...shared, uInv: inverse },
      vertexShader: /* glsl */ `
varying vec3 vDir;
uniform mat4 uInv;
void main() {
  vec4 a = uInv * vec4(position.xy, 1., 1.);
  vDir = a.xyz / a.w - cameraPosition;
  gl_Position = vec4(position.xy, 1., 1.);
}`,
      fragmentShader: `${LIGHT}
varying vec3 vDir;
void main() { gl_FragColor = vec4(airAt(normalize(vDir)), 1.); }`,
      depthWrite: false,
      depthTest: false,
    }),
  );
  air.frustumCulled = false;
  air.renderOrder = -10;

  // The strings, one ribbon each, never thinner than a pixel (thinner ones fade instead).
  const makeStrings = (flip: number): THREE.Mesh => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const n = net.lengths.length;
    const data = new Float32Array(n * 3);
    for (let e = 0; e < n; e++) {
      data[e * 3] = net.edges[e * 2] ?? 0;
      data[e * 3 + 1] = net.edges[e * 2 + 1] ?? 0;
      data[e * 3 + 2] = net.weight[e] ?? 1;
    }
    g.setAttribute('aEdge', new THREE.InstancedBufferAttribute(data, 3));
    g.instanceCount = n;
    const m = new THREE.ShaderMaterial({
      uniforms: { ...shared, uFlip: { value: flip } },
      vertexShader: `${KNOT}
attribute vec3 aEdge;
uniform vec2 uRes;
varying float vSide, vCover, vW, vMain;
varying vec3 vWorld, vT;
void main() {
  vec3 a = knotAt(aEdge.x);
  vec3 b = knotAt(aEdge.y);
  vec3 p = mix(a, b, position.x);
  vT = normalize(b - a + 1e-6);
  vWorld = p;
  vec4 ca = projectionMatrix * viewMatrix * vec4(a, 1.);
  vec4 cb = projectionMatrix * viewMatrix * vec4(b, 1.);
  vec4 c = mix(ca, cb, position.x);
  vec2 d = (cb.xy / cb.w - ca.xy / ca.w) * uRes;
  vec2 n = normalize(vec2(-d.y, d.x) + 1e-6);
  // Real thickness in pixels (a cord of 7 mm), and the ribbon a pixel wider for a soft edge.
  float px = aEdge.z * 0.0085 * projectionMatrix[1][1] * uRes.y * 0.5 / c.w;
  float w = max(px, 1.);
  vCover = min(px, 1.);
  vMain = smoothstep(0.6, 0.95, aEdge.z);
  vW = w * 0.5 + 0.75;
  vSide = position.y * vW;
  c.xy += n * position.y * vW * 2. / uRes * c.w;
  gl_Position = c;
}`,
      fragmentShader: `${LIGHT}
uniform float uFlip, uBack;
varying float vSide, vCover, vW, vMain;
varying vec3 vWorld, vT;
void main() {
  vec3 v = vWorld - cameraPosition;
  float dist = length(v);
  v /= dist;
  // A cord with the dawn behind it: dark against the light, a thread of light against the dark.
  vec3 l = normalize(vec3(0.25, 0.16, -1.));
  vec3 h = normalize(l - v);
  float th = dot(vT, h);
  float gleam = pow(max(1. - th * th, 0.), 90.);
  float tl = dot(vT, l);
  float wrap = sqrt(max(1. - tl * tl, 0.));
  vec3 c = vec3(0.021, 0.022, 0.022) + vec3(0.13, 0.115, 0.095) * wrap * 0.8;
  c += vec3(1.3, 0.95, 0.62) * gleam * 0.8;
  // In the world below they are the drawing the church came from, lit from its own lines.
  if (uFlip < 0.) c = vec3(0.62, 0.7, 0.74) * (0.35 + 0.9 * vMain);
  c = throughAir(c, v, dist);
  float edge = smoothstep(vW, vW - 1.4, abs(vSide));
  // The far ends of the strings go up into the dark.
  float a = edge * vCover * uIn;
  if (uFlip < 0.) a *= uBack * mix(0.3, 1., vMain);
  gl_FragColor = vec4(c, a);
}`,
      transparent: true,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    return mesh;
  };
  above.add(makeStrings(1));
  const drawing = makeStrings(-1);
  drawing.renderOrder = 2;
  below.add(drawing);

  // The weights: small lead shot tied at the knots, hanging a little below them.
  const bobs = (() => {
    const g = new THREE.BufferGeometry();
    const list = net.bobs.filter((b) => b.size > 0);
    const data = new Float32Array(list.length * 3);
    list.forEach((b, i) => data.set([b.n, b.size, 0], i * 3));
    g.setAttribute('position', new THREE.BufferAttribute(data, 3));
    const m = new THREE.ShaderMaterial({
      uniforms: { ...shared, uFlip: { value: 1 } },
      vertexShader: `${KNOT}
uniform vec2 uRes;
varying vec3 vWorld;
varying float vPx;
void main() {
  vec3 p = knotAt(position.x);
  float r = 0.026 * position.y;
  p.y -= r * 1.3;
  vWorld = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  vPx = r * projectionMatrix[1][1] * uRes.y / gl_Position.w;
  gl_PointSize = max(vPx * 1.5, 1.5) + 1.;
}`,
      fragmentShader: `${LIGHT}
varying vec3 vWorld;
varying float vPx;
void main() {
  vec2 q = (gl_PointCoord * 2. - 1.) * vec2(1.3, 1.02);
  // A drop of lead: round below, drawn to the knot above.
  q.x *= 1. + 0.55 * max(-q.y, 0.);
  float r = length(q);
  float aa = 2.4 / max(vPx * 1.5, 1.5);
  float a = 1. - smoothstep(1. - aa, 1., r);
  if (a < 0.01) discard;
  vec3 n = vec3(q.x, -q.y, sqrt(max(1. - r * r, 0.)));
  vec3 v = vWorld - cameraPosition;
  float dist = length(v);
  v /= dist;
  float rim = pow(1. - n.z, 2.2);
  vec3 c = vec3(0.018, 0.019, 0.021) + airAt(normalize(vec3(n.x * 0.6 + v.x, n.y * 0.5, -1.))) * rim * 0.9;
  c += vec3(0.9, 0.62, 0.38) * pow(max(dot(n, normalize(vec3(0.6, 0.25, 0.35))), 0.), 24.) * 0.35;
  gl_FragColor = vec4(throughAir(c, v, dist), a * uIn);
}`,
      transparent: true,
      depthWrite: false,
    });
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    return pts;
  })();
  above.add(bobs);

  // The plumb bobs under the ridge: turned brass, their points just under the surface. The ridge
  // of the building carries the same six, points up, until it is stone and needs them no more.
  const tipData = new Float32Array(net.tips.length * 3);
  const tipAttr = new THREE.InstancedBufferAttribute(tipData, 3);
  const makePlumbs = (flip: number): THREE.Mesh => {
    const lathe = new THREE.LatheGeometry(
      [
        [0.0006, 0],
        [0.024, 0.118],
        [0.027, 0.13],
        [0.025, 0.142],
        [0.006, 0.15],
        [0.004, 0.2],
      ].map(([r, y]) => new THREE.Vector2(r, ((y ?? 0) - 0.2) * (PLUMB / 0.2))),
      24,
    );
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', lathe.getAttribute('position'));
    g.setAttribute('normal', lathe.getAttribute('normal'));
    g.setIndex(lathe.getIndex());
    g.setAttribute('aAt', tipAttr);
    g.instanceCount = net.tips.length;
    const mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { ...shared, uFlip: { value: flip }, uLong: plumbLong },
        vertexShader: /* glsl */ `
attribute vec3 aAt;
uniform float uFlip, uSet, uLong;
varying vec3 vN, vWorld;
void main() {
  vN = vec3(normal.x, normal.y * uFlip, normal.z);
  float grow = uFlip < 0. ? 1. - uSet : 1.;
  vec3 p = position * vec3(1., uLong, 1.) * grow + aAt;
  vWorld = vec3(p.x, p.y * uFlip, p.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
}`,
        fragmentShader: `${LIGHT}
varying vec3 vN, vWorld;
void main() {
  vec3 n = normalize(vN);
  vec3 v = vWorld - cameraPosition;
  float dist = length(v);
  v /= dist;
  if (dot(n, v) > 0.) n = -n;
  vec3 r = reflect(v, n);
  float f = 0.55 + 0.45 * pow(1. - max(dot(-v, n), 0.), 4.);
  vec3 c = airAt(r) * vec3(1.15, 0.8, 0.44) * f * 1.5 + vec3(0.03, 0.02, 0.01);
  gl_FragColor = vec4(mix(airAt(v), throughAir(c, v, dist), uIn), 1.);
}`,
        side: THREE.DoubleSide,
      }),
    );
    mesh.frustumCulled = false;
    return mesh;
  };
  const plumbLong = { value: 1 };
  above.add(makePlumbs(1));
  below.add(makePlumbs(-1));

  // The building: the plan of the same knots, turned over, in stone. Every point follows its knot,
  // so what the air does to the strings the reflection shows in the walls.
  const building = (() => {
    const pos: number[] = [];
    const node: number[] = [];
    const nrm: number[] = [];
    const face: number[] = [];
    const index: number[] = [];
    type P3 = [number, number, number];
    /** Four corners (in plan units, y up from the floor), the knot each follows and how much. */
    const panel = (c: P3[], follow: [number, number][], n: P3, kind: number): void => {
      const b = pos.length / 3;
      c.forEach((q, i) => {
        pos.push(q[0], q[1] - HEIGHT, q[2]);
        node.push(follow[i]?.[0] ?? 0, follow[i]?.[1] ?? 0);
        nrm.push(...n);
        face.push(kind);
      });
      index.push(b, b + 1, b + 2, b, b + 2, b + 3);
    };
    const planAt = (i: number): P3 => [
      net.plan[i * 3] ?? 0,
      HEIGHT - (net.plan[i * 3 + 1] ?? 0),
      net.plan[i * 3 + 2] ?? 0,
    ];
    const pitch = new THREE.Vector2(RIDGE - KNEE, HALF).normalize();
    for (const q of net.quads) {
      const c = q.n.map(planAt);
      const mid = c.reduce((m, k) => m + k[0], 0) / 4;
      const side = Math.sign(mid);
      const n: P3 = q.face === 'roof' ? [side * pitch.x, pitch.y, 0] : [side, 0, 0];
      panel(
        c,
        q.n.map((k) => [k, 1]),
        n,
        q.face === 'roof' ? 1 : 0,
      );
    }
    // The gables: beside the door, over it, and up to the roof.
    const knotsOf = (z: number): number[] => {
      const out: number[] = [];
      for (let i = 0; i < net.count; i++) {
        const [, y, kz] = planAt(i);
        if (Math.abs(kz - z) < 1e-3 && y >= KNEE - 1e-3) out.push(i);
      }
      return out;
    };
    for (const z of [FRONT, BACK]) {
      const top = knotsOf(z);
      const near = (x: number): number =>
        top.reduce(
          (a, b) => (Math.abs(planAt(b)[0] - x) < Math.abs(planAt(a)[0] - x) ? b : a),
          top[0] ?? 0,
        );
      const h = (x: number): number => KNEE + (RIDGE - KNEE) * (1 - Math.abs(x) / HALF);
      const wide = HALF + 0.015;
      const xs = [-wide, -HALF * 0.66, -DOOR, -DOOR * 0.5, 0, DOOR * 0.5, DOOR, HALF * 0.66, wide];
      for (let i = 0; i + 1 < xs.length; i++) {
        const x0 = xs[i] ?? 0;
        const x1 = xs[i + 1] ?? 0;
        const open = z === FRONT && Math.abs((x0 + x1) / 2) < DOOR;
        const f0 = near(x0);
        const f1 = near(x1);
        const w = (y: number, x: number): number => Math.min(1, y / h(x));
        const kind = z === FRONT ? 2 : 3;
        const n: P3 = [0, 0, z === FRONT ? 1 : -1];
        const add = (a0: number, a1: number, b0: number, b1: number): void => {
          panel(
            [
              [x0, a0, z],
              [x1, a1, z],
              [x1, b1, z],
              [x0, b0, z],
            ],
            [
              [f0, w(a0, x0)],
              [f1, w(a1, x1)],
              [f1, w(b1, x1)],
              [f0, w(b0, x0)],
            ],
            n,
            kind,
          );
        };
        if (!open) add(-0.03, -0.03, RING, RING);
        add(RING, RING, h(x0), h(x1));
      }
    }
    // The roof runs past the walls: a thin edge that throws the shade a house needs.
    // Bay by bay, each corner on the knot under it, so it never parts from the wall.
    const lap = 0.16;
    const up = 0.055;
    const low = KNEE - (lap * (RIDGE - KNEE)) / HALF;
    const under = (z: number, x: number): [number, number] => {
      const top = knotsOf(z);
      const i = top.reduce(
        (m, k) => (Math.abs(planAt(k)[0] - x) < Math.abs(planAt(m)[0] - x) ? k : m),
        top[0] ?? 0,
      );
      return [i, 1];
    };
    for (const side of [-1, 1]) {
      const n: P3 = [side * pitch.x, pitch.y, 0];
      const x1 = side * (HALF + lap);
      for (let bay = 0; bay < BAYS; bay++) {
        const za = FRONT - bay * BAY;
        const zb = za - BAY;
        const z0 = bay === 0 ? za + lap : za;
        const z1 = bay === BAYS - 1 ? zb - lap : zb;
        const ra = under(za, 0);
        const rb = under(zb, 0);
        const ka = under(za, side * HALF);
        const kb = under(zb, side * HALF);
        // prettier-ignore
        panel([[0, RIDGE + up, z0], [x1, low + up, z0], [x1, low + up, z1], [0, RIDGE + up, z1]], [ra, ka, kb, rb], n, 1);
        // prettier-ignore
        panel([[x1, low - 0.03, z0], [x1, low + up, z0], [x1, low + up, z1], [x1, low - 0.03, z1]], [ka, ka, kb, kb], [side, 0, 0], 4);
        if (bay > 0) continue;
        // prettier-ignore
        panel([[0, RIDGE - 0.03, z0], [x1, low - 0.03, z0], [x1, low + up, z0], [0, RIDGE + up, z0]], [ra, ka, ka, ra], [0, 0, 1], 4);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aFollow', new THREE.Float32BufferAttribute(node, 2));
    g.setAttribute('aNormal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute('aFace', new THREE.Float32BufferAttribute(face, 1));
    g.setIndex(index);
    const m = new THREE.ShaderMaterial({
      uniforms: { ...shared, uRest: { value: restTex }, uFlip: { value: -1 } },
      vertexShader: `${KNOT}
uniform highp sampler2D uRest;
attribute vec2 aFollow;
attribute vec3 aNormal;
attribute float aFace;
varying vec3 vWorld, vN, vPlan;
varying float vFace;
void main() {
  vPlan = vec3(position.x, position.y + ${HEIGHT.toFixed(4)}, ${FRONT.toFixed(4)} - position.z) / ${SCALE.toFixed(6)};
  vec3 r = texelFetch(uRest, ivec2(int(mod(aFollow.x, ${TEX_W}.)), int(floor(aFollow.x / ${TEX_W}.))), 0).xyz;
  vec3 move = knotAt(aFollow.x) - vec3(r.x, -r.y, r.z);
  // Stone follows, but only so far.
  move *= 0.7 / (1. + 9. * length(move));
  vWorld = position + move * aFollow.y;
  vN = aNormal;
  vFace = aFace;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
}`,
      fragmentShader: `${LIGHT}
${NOISE}
uniform float uBack;
varying vec3 vWorld, vN, vPlan;
varying float vFace;
float band(float d, float half_, float w) { return smoothstep(half_ + w, half_ - w, abs(d)); }
void main() {
  vec3 v = vWorld - cameraPosition;
  float dist = length(v);
  v /= dist;
  vec3 n = normalize(vN);
  bool inside = dot(n, v) > 0.;
  vec3 m = vPlan;
  vec3 px = max(fwidth(m), vec3(1e-4)) * 0.7;
  // Going back: the roof comes off, then the walls, course by course, down to the ground.
  float course = floor((m.x + m.z) * 0.5 + 0.5 * mod(floor(m.y / 0.4), 2.));
  float level = mix(13.4, -1.8, uBack) + 1.3 * hash(vec2(floor(m.y / 0.4), course));
  if (floor(m.y / 0.4) * 0.4 > level) discard;
  int face = int(vFace + 0.5);
  vec3 flame = vec3(1., 0.5, 0.185);
  float breath = 0.94 + 0.06 * sin(uTime * 0.6);
  vec2 at_ = face == 0 ? vec2(m.z, m.y) : vec2(m.x, m.y);
  float trowel = noise(at_ * 2.1) * 0.55 + noise(at_ * 9.) * 0.3 + noise(at_ * 31.) * 0.15;
  vec3 render_ = vec3(0.80, 0.78, 0.73) * (0.93 + 0.12 * trowel);
  vec3 concrete = vec3(0.40, 0.40, 0.385) * (0.8 + 0.3 * trowel);
  // Dawn from behind the model and to the left, a grey sky everywhere, the floor's warmth low down.
  float key = max(dot(n, normalize(vec3(0.62, 0.3, -0.72))), 0.);
  float fill = max(dot(n, normalize(vec3(0.2, 0.25, 0.95))), 0.);
  vec3 light = vec3(0.128, 0.156, 0.16) * (0.42 + 0.62 * fill + 0.5 * max(n.y, 0.));
  light += vec3(0.98, 0.73, 0.5) * key * 0.42;
  light *= mix(0.55, 1., smoothstep(0., 2.2, m.y));
  vec3 c;
  vec3 lit = vec3(0.);
  float bay = mod(m.z, 6.);
  if (inside) {
    // Seen through the door: white walls washed by the lamps on the ring beam, and a cedar roof.
    float wash = exp(-abs(m.y - 5.7) * 0.32) * 0.95 + 0.4 * exp(-m.y * 0.5);
    c = render_ * vec3(1., 0.62, 0.32) * wash * 1.15;
    if (face == 1) c = vec3(0.34, 0.14, 0.05) * (0.7 + 0.5 * noise(vec2(m.z * 6., m.x))) * 1.1;
    if (face == 0) {
      float col = band(bay - 3., 2.78, px.z);
      c *= mix(0.42, 1., col);
    }
    c *= breath;
  } else if (face == 0) {
    // The side: render and two tall lights to a bay below the ring beam, a pierced screen above it.
    c = render_ * light;
    float w = abs(abs(bay - 3.) - 1.45);
    float hole = band(w, 0.59, px.z) * band(m.y - 2.7, 1.9, px.y);
    float pane = band(w, 0.52, px.z) * band(m.y - 2.7, 1.83, px.y) * (1. - band(m.y - 3.75, 0.035, px.y));
    float glow = exp(-m.y * 0.22) * (0.75 + 0.5 * noise(vec2(floor(m.z / 3.) * 7.1, 2.)));
    // Under each light the sill keeps a little of it.
    lit += flame * 0.16 * exp(-max(0.8 - m.y, 0.) * 4.) * step(m.y, 0.8) * band(w, 0.7, 0.35);
    c = mix(c, vec3(0.006), hole);
    lit = mix(lit, flame * glow * 0.8, hole * pane);
    float screen = band(m.y - 7.5, 1.72, px.y) * band(bay - 3., 2.72, px.z);
    vec2 cell = abs(fract(vec2(bay, m.y - 5.5) / 0.4) - 0.5);
    float aa = max(px.y, px.z) / 0.4;
    // Far away the holes are smaller than a pixel: there the screen is simply as bright as they are.
    float lattice = smoothstep(0.36 + aa, 0.36 - aa, cell.x + cell.y);
    lattice = mix(lattice, 0.27, smoothstep(0.3, 0.9, aa));
    float under = 0.5 + 0.75 * exp(-(m.y - 5.6) * 0.42);
    c = mix(c, vec3(0.26, 0.17, 0.1) * light * 1.2, screen);
    lit += flame * lattice * screen * under * 1.25;
    float beam = max(band(m.y - 5.3, 0.22, px.y), smoothstep(9.45 - px.y, 9.45 + px.y, m.y));
    float column = 1. - band(bay - 3., 2.76, px.z);
    c = mix(c, concrete * light, max(beam, column));
    lit *= 1. - max(beam, column);
    // The roof's edge shades the top of the wall.
    c *= 1. - 0.6 * smoothstep(8.8, 10., m.y);
  } else if (face == 2 || face == 3) {
    float roof = 12.1 - abs(m.x) * 0.3;
    c = render_ * light;
    float ring = band(m.y - 5.3, 0.2, px.y);
    float col = max(band(abs(m.x) - 2.55, 0.15, px.x), band(abs(m.x) - 6.85, 0.16, px.x));
    // The frame shows only as a shallow relief in the render.
    c = mix(c, c * 0.83, max(ring, col));
    c *= 1. - 0.55 * exp(-max(roof - m.y, 0.) * 2.4);
    // The dawn grazes it from the right; the far corner stays in the blue of the sky.
    c *= mix(vec3(0.66, 0.76, 0.8), vec3(1.1, 1.04, 0.97), smoothstep(-8., 7.5, m.x + (m.y - 6.) * 0.25));
    if (face == 2) {
      // What leaves by the door catches the jambs and the floor's edge.
      float e = max(abs(m.x) - 2.4, 0.);
      lit += flame * 0.075 * exp(-e * 0.9 - max(m.y - 5.5, 0.) * 0.8);
    }
  } else if (face == 1) {
    // Graphite sheet with standing seams; it takes the sky.
    float seam = band(fract(m.z / 0.6) - 0.5, 0.05, px.z / 0.6);
    seam *= 1. - smoothstep(0.1, 0.45, px.z);
    float g = pow(1. - abs(dot(n, v)), 3.);
    c = vec3(0.075, 0.083, 0.09) * light * 2.2 + airAt(reflect(v, n)) * (0.06 + 0.5 * g);
    c *= 1. + 0.5 * seam;
  } else {
    c = vec3(0.06, 0.065, 0.07) * light * 2.;
  }
  c += lit * breath;
  gl_FragColor = vec4(mix(airAt(v), throughAir(c, v, dist), uIn), 1.);
}`,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    return mesh;
  })();
  below.add(building);

  // The ground it stands on: it holds its shadow, and the light that leaves by the door.
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: shared,
      vertexShader: /* glsl */ `
varying vec3 vWorld;
void main() {
  vWorld = (modelMatrix * vec4(position, 1.)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
}`,
      fragmentShader: `${LIGHT}
${NOISE}
uniform float uBack;
varying vec3 vWorld;
void main() {
  vec3 v = vWorld - cameraPosition;
  float dist = length(v);
  v /= dist;
  vec3 m = vec3(vWorld.x, 0., ${FRONT.toFixed(3)} - vWorld.z) / ${SCALE.toFixed(6)};
  // With the walls gone there is no lamp left inside.
  vec3 flame = vec3(1., 0.5, 0.185) * (1. - smoothstep(0.35, 0.95, uBack));
  float far = 1. - smoothstep(8., 40., dist);
  float rough = mix(0.5, noise(m.xz * 0.35) * 0.5 + noise(m.xz * 1.6) * 0.3 + noise(m.xz * 7.) * 0.2, far);
  vec3 rock = vec3(0.30, 0.295, 0.28) * (0.62 + 0.76 * rough);
  // Distance to the walls, in metres: the ground darkens where the building meets it.
  vec2 q = abs(vec2(m.x, m.z - 15.)) - vec2(7., 15.);
  float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.);
  float open = 1. - 0.8 * exp(-max(d, 0.) * 0.75) - 0.12 * exp(-max(d, 0.) * 0.16);
  vec3 c = rock * vec3(0.074, 0.1, 0.107) * open;
  // The long soft shadow away from the dawn.
  float s = smoothstep(-9., -1., m.x * 0.4 - m.z) * smoothstep(22., 2., -m.z) * smoothstep(12., 5., abs(m.x + m.z * 0.6));
  c *= 1. - 0.35 * s * step(m.z, 0.);
  // The door's light: as wide as the opening at the sill, wider and softer as it goes out.
  float out_ = max(-m.z, 0.);
  float spread = 2.4 + out_ * 0.42;
  float edge = 0.12 + out_ * 0.22;
  float fan = smoothstep(spread + edge, spread - edge, abs(m.x)) * exp(-out_ * 0.17) * smoothstep(0.1, -0.1, m.z);
  c += rock * flame * fan * 1.5;
  // The side lights, in soft pools along the walls.
  float bay = mod(m.z, 6.);
  float w = abs(abs(bay - 3.) - 1.45);
  float along = smoothstep(-0.5, 1., m.z) * smoothstep(30.5, 29., m.z);
  float away = max(abs(m.x) - 7., 0.);
  c += rock * flame * along * step(7., abs(m.x)) * exp(-away * 0.55) * (0.25 + 0.75 * exp(-w * w * 1.6 / (1. + away))) * 0.5;
  if (d < -0.12) {
    // Inside, a polished floor.
    c = rock * vec3(0.05, 0.066, 0.07) * uBack + vec3(0.12, 0.115, 0.11) * flame * (1.1 + 1.6 * exp(-abs(abs(m.x) - 6.) * 0.6)) * (0.8 + 0.3 * rough);
    c += flame * 0.16 * exp(-abs(m.x) * 0.9) * smoothstep(0., 24., m.z);
    // The pews, either side of the aisle, from 4 m in.
    float row = abs(fract(m.z) - 0.5);
    float pw = fwidth(m.z) + 0.02;
    float pew = smoothstep(0.2 + pw, 0.2 - pw, row) * smoothstep(0.02, -0.02, abs(abs(m.x) - 3.7) - 2.1) * step(4., m.z) * step(m.z, 22.);
    c *= 1. - 0.78 * pew * (1. - uBack);
  }
  gl_FragColor = vec4(mix(airAt(v), throughAir(c, v, dist), uIn), 1.);
}`,
    }),
  );
  ground.position.y = -HEIGHT;
  ground.frustumCulled = false;
  below.add(ground);

  // Drops: water gathers on a weight, lets go, falls, and opens a ring. Each world has its half.
  const DROPS = 5;
  const dropData = new Float32Array(DROPS * 3).fill(-99);
  const dropAttr = new THREE.BufferAttribute(dropData, 3);
  const makeDrops = (flip: number): THREE.Points => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', dropAttr);
    const pts = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: { ...shared, uFlip: { value: flip } },
        vertexShader: /* glsl */ `
uniform float uFlip;
uniform vec2 uRes;
void main() {
  vec3 p = position;
  gl_Position = p.y < 0. ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(p.x, p.y * uFlip, p.z, 1.);
  gl_PointSize = max(0.05 * projectionMatrix[1][1] * uRes.y * 0.5 / gl_Position.w, 3.);
}`,
        fragmentShader: /* glsl */ `
void main() {
  vec2 q = gl_PointCoord * 2. - 1.;
  float a = exp(-q.x * q.x * 14. - q.y * q.y * 3.) * 0.9;
  gl_FragColor = vec4(vec3(1.2, 0.98, 0.72) * a, a * 0.6);
}`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    pts.frustumCulled = false;
    return pts;
  };
  above.add(makeDrops(1));
  below.add(makeDrops(-1));

  // The surface between the two.
  const waterUniforms = {
    ...shared,
    uOther: { value: null as THREE.Texture | null },
    uWave: { value: basin.texture },
    uVP: { value: new THREE.Matrix4() },
    uTip: { value: net.tips.map(() => new THREE.Vector3()) },
    uUnder: { value: 0 },
  };
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: waterUniforms,
      vertexShader: /* glsl */ `
varying vec3 vWorld;
void main() {
  vWorld = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
}`,
      fragmentShader: `${LIGHT}
uniform sampler2D uOther, uWave;
uniform mat4 uVP;
uniform vec3 uTip[${net.tips.length}];
uniform float uUnder;
varying vec3 vWorld;
vec2 slopeAt(vec2 p) {
  vec2 uv = (p - vec2(0., ${BASIN_Z.toFixed(1)})) / ${BASIN.toFixed(1)} + 0.5;
  vec2 e = abs(uv - 0.5) * 2.;
  float in_ = 1. - smoothstep(0.84, 0.98, max(e.x, e.y));
  if (in_ <= 0.) return vec2(0.);
  const float d = ${(1 / GRID).toFixed(8)};
  // Four taps between the cells: a smooth surface, with no steps from cell to cell.
  float a = texture2D(uWave, uv + vec2(-d, -d)).r, b = texture2D(uWave, uv + vec2(d, -d)).r;
  float c = texture2D(uWave, uv + vec2(-d, d)).r, e2 = texture2D(uWave, uv + vec2(d, d)).r;
  float l = texture2D(uWave, uv - vec2(d * 1.4, 0.)).r, r = texture2D(uWave, uv + vec2(d * 1.4, 0.)).r;
  float n = texture2D(uWave, uv - vec2(0., d * 1.4)).r, t = texture2D(uWave, uv + vec2(0., d * 1.4)).r;
  vec2 near = vec2(b - a + e2 - c, c - a + e2 - b) * 0.5 / (2. * d);
  vec2 wide = vec2(r - l, t - n) / (2.8 * d);
  return mix(near, wide, 0.5) / ${BASIN.toFixed(1)} * in_;
}
void main() {
  vec3 v = vWorld - cameraPosition;
  float dist = length(v);
  v /= dist;
  // The mean slope over what the pixel covers: far ripples are seen edge-on and would shimmer.
  vec2 fx = dFdx(vWorld.xz), fy = dFdy(vWorld.xz);
  vec2 g = slopeAt(vWorld.xz) * 0.4;
  g += (slopeAt(vWorld.xz + fy * 0.4) + slopeAt(vWorld.xz - fy * 0.4)) * 0.2;
  g += (slopeAt(vWorld.xz + fx * 0.4) + slopeAt(vWorld.xz - fx * 0.4)) * 0.1;
  // The water climbs a little up the brass where it is wet (a meniscus).
  for (int i = 0; i < ${net.tips.length}; i++) {
    vec2 q = vWorld.xz - uTip[i].xy;
    float r = length(q) + 1e-4;
    g -= q / r * uTip[i].z * exp(-r / 0.05);
  }
  vec3 n = normalize(vec3(-g.x, 1., -g.y));
  // The ray after the mirror, seen in the mirrored world: straight on when the water is still.
  vec3 m = reflect(v, n);
  m.y = -m.y;
  if (m.y * v.y < 0.) m.y = v.y * 0.05;
  m = normalize(m);
  // As far as the model stands behind this bit of water (or the mist, beyond it).
  float reach = clamp((${(FRONT - 1).toFixed(2)} - vWorld.z) / min(m.z, -0.05), 0.35, 9.);
  vec4 clip = uVP * vec4(vWorld + m * reach, 1.);
  vec2 uv = clip.xy / clip.w * 0.5 + 0.5;
  vec4 straight = uVP * vec4(vWorld + v * reach, 1.);
  uv += gl_FragCoord.xy / uRes2 - (straight.xy / straight.w * 0.5 + 0.5);
  vec3 c = texture2D(uOther, clamp(uv, 0.001, 0.999)).rgb;
  // Water gives back less the steeper you look into it; dark stone lies under it.
  float cosi = abs(dot(v, n));
  float f = 0.02 + 0.98 * pow(1. - cosi, 5.);
  float mirror = mix(0.62, 1., smoothstep(0., 0.55, f));
  vec3 deep = vec3(0.005, 0.0085, 0.0095);
  mirror = mix(mirror, 1., uUnder);
  c = mix(deep, c, mirror);
  gl_FragColor = vec4(c, 1.);
}`
        .replace('uniform float uUnder;', 'uniform float uUnder;\nuniform vec2 uRes;')
        .replace('uRes2', 'uRes'),
      side: THREE.DoubleSide,
    }),
  );
  water.frustumCulled = false;

  const target = (samples: number): THREE.WebGLRenderTarget =>
    new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType,
      samples,
      depthBuffer: samples > 0,
      generateMipmaps: false,
    });
  const other = target(4);
  const main = target(4);
  const glowA = target(0);
  const glowB = target(0);

  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  screen.frustumCulled = false;
  const screenScene = new THREE.Scene();
  screenScene.add(screen);
  const flat = new THREE.Camera();
  const FULL = /* glsl */ `
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0., 1.); }`;
  const blur = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: null }, uDir: { value: new THREE.Vector2() }, uCut: { value: 0 } },
    vertexShader: FULL,
    fragmentShader: /* glsl */ `
varying vec2 vUv;
uniform sampler2D uMap;
uniform vec2 uDir;
uniform float uCut;
vec3 s(vec2 o) { vec3 c = texture2D(uMap, vUv + o).rgb; return min(c, 4.) * mix(1., smoothstep(0.12, 0.7, dot(c, vec3(0.3, 0.6, 0.1))), uCut); }
void main() {
  vec3 c = s(vec2(0.)) * 0.2;
  for (int i = 1; i <= 5; i++) {
    float f = float(i);
    c += (s(uDir * f * 1.5) + s(-uDir * f * 1.5)) * 0.4 * exp(-f * f * 0.11) * 0.42;
  }
  gl_FragColor = vec4(c, 1.);
}`,
    depthTest: false,
    depthWrite: false,
  });
  const print = new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uMap: { value: main.texture },
      uGlow: { value: glowA.texture },
      uDusk: { value: 0 },
    },
    vertexShader: FULL,
    fragmentShader: /* glsl */ `
varying vec2 vUv;
uniform sampler2D uMap, uGlow;
uniform float uTime, uDusk;
uniform vec2 uRes;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 film(vec3 x) {
  x *= 1.12;
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0., 1.);
}
void main() {
  vec3 c = texture2D(uMap, vUv).rgb;
  c += texture2D(uGlow, vUv).rgb * 0.16;
  vec2 q = vUv - vec2(0.5, 0.56);
  c *= 1. - 0.42 * smoothstep(0.25, 0.95, length(q * vec2(1.05, 0.95)));
  c *= 1. - uDusk;
  c = film(c * 1.35);
  c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - 0.055, step(0.0031308, c));
  float g = hash(floor(vUv * uRes) + fract(uTime) * 61.) + hash(floor(vUv * uRes) * 1.7 + 9. + fract(uTime) * 37.) - 1.;
  c += g * 0.013;
  gl_FragColor = vec4(c, 1.);
}`,
    depthTest: false,
    depthWrite: false,
  });

  let w = 1;
  let h = 1;
  const resize = (): void => {
    const cw = Math.max(1, o.canvas.clientWidth);
    const ch = Math.max(1, o.canvas.clientHeight);
    w = Math.round(cw * dpr);
    h = Math.round(ch * dpr);
    renderer.setSize(w, h, false);
    for (const t of [other, main]) t.setSize(w, h);
    for (const t of [glowA, glowB]) t.setSize(Math.ceil(w / 5), Math.ceil(h / 5));
    shared.uRes.value.set(w, h);
    camera.aspect = cw / ch;
  };

  let progress = 0;
  let shown = 0;
  let time = 0;
  /**
   * The camera. Level at first, like an architect's view camera: the lens slides instead of
   * tilting, so everything that hangs stays plumb in the frame.
   */
  const eye = new THREE.Vector3();
  const look = new THREE.Vector3();
  const sway = new THREE.Vector2();
  const swayTo = new THREE.Vector2();
  const place = (p: number): void => {
    const tall = camera.aspect < 0.8;
    const down = ease(0, 0.44, p);
    const land = ease(0.38, 0.8, p);
    const enter = ease(0.72, 1, p);
    // The first screen, the crossing (eye on the waterline), the ground before the door, the door.
    let y = lerp(tall ? 1.75 : 1.28, -0.7, down);
    let away = lerp(tall ? 25 : 19.5, 11.5, down);
    y = lerp(y, -HEIGHT + 0.62, land);
    away = lerp(away, 9, land);
    y = lerp(y, -HEIGHT + 1.05, enter);
    away = lerp(away, tall ? 8.2 : 6.6, enter);
    const angle = lerp(tall ? 0.42 : 0.52, 0, ease(0.12, 0.86, p)) + sway.x * 0.03 * (1 - enter);
    // Round the facade's foot, not the middle of the nave.
    const cx = lerp(tall ? 0.75 : 0, 0, ease(0.1, 0.7, p));
    eye.set(
      cx + Math.sin(angle) * away,
      y + sway.y * 0.08 * (1 - down),
      FRONT + Math.cos(angle) * away,
    );
    camera.position.copy(eye);
    const rise = ease(0.44, 0.74, p) * (1 - 0.45 * ease(0.8, 1, p));
    look.set(cx, eye.y + rise * (tall ? 2.6 : 1.5), FRONT);
    camera.up.set(0, 1, 0);
    camera.lookAt(look);
    camera.fov = lerp(tall ? 38 : 33, tall ? 58 : 48, ease(0.2, 0.75, p));
    camera.updateProjectionMatrix();
    const e = camera.projectionMatrix.elements;
    // The lens shift: the waterline high in the frame, the model to the right of the words.
    e[8] = (tall ? 0 : -0.2) * (1 - ease(0.05, 0.42, p));
    e[9] = (tall ? -0.55 : -0.5) * (1 - ease(0.08, 0.5, p));
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld(true);
  };

  // The hand: a ray through the pointer that moves the air near the strings and wets the water.
  const push: Push = {
    ox: 0,
    oy: 0,
    oz: 0,
    dx: 0,
    dy: 0,
    dz: -1,
    vx: 0,
    vy: 0,
    strength: 0,
  };
  const hand = { x: 0, y: 0, px: 0, py: 0, on: false, fresh: true };
  const onWater = new THREE.Vector3();
  const lastWater = new THREE.Vector3(NaN, 0, 0);
  const ray = new THREE.Vector3();
  const moveHand = (dt: number): void => {
    push.strength *= Math.exp(-dt * 7);
    if (!hand.on) {
      lastWater.x = NaN;
      return;
    }
    ray.set(hand.x, hand.y, 0.5).unproject(camera).sub(camera.position).normalize();
    const speed = Math.max(dt, 0.008);
    const mx = ((hand.x - hand.px) * camera.aspect) / speed;
    const my = (hand.y - hand.py) / speed;
    hand.px = hand.x;
    hand.py = hand.y;
    const above0 = ray.y >= 0;
    const t = above0 ? 0 : -camera.position.y / ray.y;
    onWater.copy(ray).multiplyScalar(t).add(camera.position);
    const move = Math.hypot(mx, my);
    if (move > 0.02 && camera.position.y > 0) {
      // Below the waterline the hand moves the reflection's twin: the same strings, from above.
      const flip = above0 ? 1 : -1;
      push.ox = camera.position.x;
      push.oy = camera.position.y * flip;
      push.oz = camera.position.z;
      push.dx = ray.x;
      push.dy = ray.y * flip;
      push.dz = ray.z;
      push.vx = THREE.MathUtils.clamp(mx * 10, -20, 20);
      push.vy = THREE.MathUtils.clamp(my * flip * 3, -5, 5);
      push.strength = Math.min(1, push.strength + move * dt * 6);
    }
    if (!above0 && camera.position.y > 0.05 && Math.abs(onWater.z - BASIN_Z) < BASIN / 2) {
      if (Number.isFinite(lastWater.x)) {
        const far = onWater.distanceTo(lastWater);
        if (far > 0.02 && far < 4) {
          const n = Math.min(4, Math.ceil(far / 0.16));
          const amount = -Math.min(0.012, 0.003 + far * 0.012);
          for (let i = 1; i <= n; i++) {
            const f = i / n;
            basin.touch(
              lerp(lastWater.x, onWater.x, f),
              lerp(lastWater.z, onWater.z, f),
              0.13,
              amount,
            );
          }
        }
      }
      lastWater.copy(onWater);
    } else lastWater.x = NaN;
  };

  // Drops, from the weights in front, on an uneven beat.
  interface Drop {
    y: number;
    v: number;
    x: number;
    z: number;
    on: boolean;
  }
  const drops: Drop[] = Array.from({ length: DROPS }, () => ({
    y: 0,
    v: 0,
    x: 0,
    z: 0,
    on: false,
  }));
  const wet = net.bobs.filter((b) => b.size >= 0.8).map((b) => b.n);
  let nextDrop = 1.6;
  let turn = 3;
  const moveDrops = (dt: number): void => {
    nextDrop -= dt;
    if (nextDrop <= 0 && camera.position.y > 0.3) {
      const free = drops.find((d) => !d.on);
      const n = wet[(turn * 7) % wet.length] ?? net.tips[0] ?? 0;
      turn++;
      nextDrop = 1.3 + 2.2 * (0.5 + 0.5 * Math.sin(turn * 12.9898));
      if (free) {
        free.on = true;
        free.x = net.pos[n * 3] ?? 0;
        free.y = (net.pos[n * 3 + 1] ?? 0) - 0.09;
        free.z = net.pos[n * 3 + 2] ?? 0;
        free.v = 0;
        // Every other one lets go of the dark ceiling the strings hang from, nearer to the visitor.
        if (turn % 3 !== 0) {
          const u = (turn * 0.618) % 1;
          // On the water between the visitor and the facade: that is the water that shows it.
          const f = 0.22 + 0.42 * ((turn * 0.7549) % 1);
          free.z = lerp(FRONT, camera.position.z, f);
          free.x = lerp(0, camera.position.x, f) + (u - 0.6) * 6.4 * (1 - f * 0.6);
          free.y = HEIGHT;
        }
      }
    }
    drops.forEach((d, i) => {
      if (d.on) {
        d.v += 9.8 * dt;
        d.y -= d.v * dt;
        if (d.y <= 0) {
          d.on = false;
          basin.touch(d.x, d.z, 0.24, -0.16);
        }
      }
      dropData.set([d.x, d.on ? d.y : -99, d.z], i * 3);
    });
    dropAttr.needsUpdate = true;
  };

  const tipNow = net.tips.map(() => new THREE.Vector3());
  const tipWas = net.tips.map(() => new THREE.Vector3());
  const readTips = (): void => {
    net.tips.forEach((n, i) => {
      tipNow[i]?.set(net.pos[n * 3] ?? 0, net.pos[n * 3 + 1] ?? 0, net.pos[n * 3 + 2] ?? 0);
    });
  };
  /**
   * The bobs write on the water as they swing: each one pushes up the water ahead of it and leaves
   * a hollow behind, and lets the surface follow it when it rises or sinks.
   */
  const moveTips = (): void => {
    readTips();
    tipNow.forEach((now, i) => {
      const was = tipWas[i];
      if (!was) return;
      tipData.set([now.x, now.y, now.z], i * 3);
      const wet = now.y - PLUMB * plumbLong.value < 0.012;
      waterUniforms.uTip.value[i]?.set(now.x, now.z, wet ? 0.42 : 0);
      const vx = now.x - was.x;
      const vz = now.z - was.z;
      const moved = Math.hypot(vx, vz);
      if (wet && moved > 2e-5) {
        const ux = (vx / moved) * 0.07;
        const uz = (vz / moved) * 0.07;
        const a = Math.min(moved * 1.6, 0.01);
        basin.touch(now.x + ux, now.z + uz, 0.1, a);
        basin.touch(now.x - ux, now.z - uz, 0.1, -a);
      }
      const rise = now.y - was.y;
      if (wet && Math.abs(rise) > 2e-5) {
        basin.touch(now.x, now.z, 0.1, THREE.MathUtils.clamp(rise * 1.4, -0.008, 0.008));
      }
      was.copy(now);
    });
    tipAttr.needsUpdate = true;
  };

  // Let the strings take their weight before anyone looks, and cut the bobs to reach the water.
  let level = 0;
  for (let i = 0; i < 200; i++) {
    stepNet(net, 1 / 40, i / 40, push, 0);
    if (i < 100) continue;
    readTips();
    level += tipNow.reduce((m, t) => m + t.y, 0) / tipNow.length / 100;
  }
  plumbLong.value = (level + 0.016) / PLUMB;
  tipNow.forEach((t, i) => tipWas[i]?.copy(t));

  const draw = (material: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void => {
    screen.material = material;
    renderer.setRenderTarget(to);
    renderer.render(screenScene, flat);
  };

  const frame = (dt: number): void => {
    time += dt;
    shared.uTime.value = time;
    shown = Math.min(1, shown + dt / 1.6);
    shared.uIn.value = shown * shown * (3 - 2 * shown);
    const settle = ease(0.3, 0.6, progress);
    shared.uSet.value = settle;
    shared.uBack.value = THREE.MathUtils.smoothstep(progress, 0.68, 0.97);
    drawing.visible = progress > 0.68;
    sway.lerp(swayTo, 1 - Math.exp(-dt * 2.2));
    place(progress);
    moveHand(dt);
    stepNet(net, dt, time, push, settle);
    sendKnots();
    moveTips();
    moveDrops(dt);
    basin.step(dt);
    waterUniforms.uWave.value = basin.texture;

    const over = camera.position.y >= 0;
    // At the crossing both sides are equally clear, so the eye passes without a step in the light.
    waterUniforms.uUnder.value = over
      ? 1 - THREE.MathUtils.smoothstep(camera.position.y, 0, 0.9)
      : 1;
    const near = over ? above : below;
    const far = over ? below : above;
    const vp = waterUniforms.uVP.value;
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    inverse.value.copy(vp).invert();

    far.add(air);
    renderer.setRenderTarget(other);
    renderer.clear();
    renderer.render(far, camera);
    near.add(air, water);
    waterUniforms.uOther.value = other.texture;
    renderer.setRenderTarget(main);
    renderer.clear();
    renderer.render(near, camera);

    const u = blur.uniforms as Record<string, THREE.IUniform>;
    const set = (map: THREE.Texture, x: number, y: number, cut: number): void => {
      (u['uMap'] as THREE.IUniform).value = map;
      ((u['uDir'] as THREE.IUniform).value as THREE.Vector2).set(x, y);
      (u['uCut'] as THREE.IUniform).value = cut;
    };
    set(main.texture, 1 / glowA.width, 0, 1);
    draw(blur, glowB);
    set(glowB.texture, 0, 1 / glowA.height, 0);
    draw(blur, glowA);
    draw(print, null);
  };

  resize();
  return {
    setProgress(p) {
      progress = p;
    },
    pointer(x, y, down) {
      const nx = (x / Math.max(1, o.canvas.clientWidth)) * 2 - 1;
      const ny = 1 - (y / Math.max(1, o.canvas.clientHeight)) * 2;
      if (!hand.on) {
        hand.px = nx;
        hand.py = ny;
      }
      hand.on = true;
      hand.x = nx;
      hand.y = ny;
      if (!o.mobile) swayTo.set(nx, ny);
      if (down) {
        // A finger set down on the water makes a ring of its own.
        ray.set(nx, ny, 0.5).unproject(camera).sub(camera.position).normalize();
        if (ray.y < -0.02 && camera.position.y > 0) {
          const t = -camera.position.y / ray.y;
          basin.touch(camera.position.x + ray.x * t, camera.position.z + ray.z * t, 0.24, -0.17);
        }
      }
    },
    leave() {
      hand.on = false;
      swayTo.set(0, 0);
    },
    resize,
    lighter() {
      if (dpr <= 1) return false;
      dpr = Math.max(1, dpr * 0.8);
      resize();
      return true;
    },
    frame,
    dispose() {
      basin.dispose();
      for (const t of [other, main, glowA, glowB]) t.dispose();
      renderer.dispose();
    },
  };
}
