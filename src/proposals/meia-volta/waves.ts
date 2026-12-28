/**
 * Half turn, the surface: one tile of a calm sea (many small sines crossing about one wind, so it
 * repeats without a seam) and the ripples the visitor's hand leaves on it.
 *
 * The tile holds slopes, not heights, and in its third channel the square of the slope. Its
 * mipmaps then carry, for any pixel however far, the mean slope and how much slope was averaged
 * away: the water turns what it cannot draw into roughness. That is what keeps the far sea a
 * smooth stretched mirror and never a field of grain.
 */
import * as THREE from 'three';

export function waveTile(size = 256): THREE.DataTexture {
  let seed = 20261228;
  const random = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  // Whole numbers of waves across the tile, spread about the wind (+x), the long ones strongest.
  const waves: { x: number; y: number; a: number; p: number }[] = [];
  while (waves.length < 46) {
    const k = 2 + 24 * random() ** 1.8;
    const spread = (random() + random() + random() - 1.5) * 1.15;
    const x = Math.round(k * Math.cos(spread));
    const y = Math.round(k * Math.sin(spread));
    const n = Math.hypot(x, y);
    if (n < 2 || waves.some((w) => w.x === x && w.y === y)) continue;
    // Slope per wave: falls slowly with the wavenumber.
    waves.push({ x, y, a: n ** -0.62, p: random() * Math.PI * 2 });
  }
  let sum = 0;
  for (const w of waves) sum += (w.a * w.a) / 2;
  const norm = 1 / Math.sqrt(sum);
  const data = new Uint16Array(size * size * 4);
  const half = (v: number): number => THREE.DataUtils.toHalfFloat(v);
  // cos(a + b) from tables, so the tile is made in a few milliseconds.
  const table = (freq: (w: (typeof waves)[number]) => number): [Float32Array, Float32Array] => {
    const c = new Float32Array(size * waves.length);
    const s = new Float32Array(size * waves.length);
    waves.forEach((w, j) => {
      for (let i = 0; i < size; i++) {
        const t = (2 * Math.PI * freq(w) * i) / size;
        c[j * size + i] = Math.cos(t);
        s[j * size + i] = Math.sin(t);
      }
    });
    return [c, s];
  };
  const [cx, sx] = table((w) => w.x);
  const [cy, sy] = table((w) => w.y);
  const phase = waves.map((w) => [Math.cos(w.p), Math.sin(w.p)] as const);
  const dirs = waves.map((w) => {
    const n = Math.hypot(w.x, w.y);
    return [(w.x / n) * w.a * norm, (w.y / n) * w.a * norm] as const;
  });
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let gx = 0;
      let gy = 0;
      for (let j = 0; j < waves.length; j++) {
        const a = j * size + x;
        const b = j * size + y;
        const c = (cx[a] ?? 0) * (cy[b] ?? 0) - (sx[a] ?? 0) * (sy[b] ?? 0);
        const s = (sx[a] ?? 0) * (cy[b] ?? 0) + (cx[a] ?? 0) * (sy[b] ?? 0);
        const [pc, ps] = phase[j] ?? [1, 0];
        const v = c * pc - s * ps;
        const [dx, dy] = dirs[j] ?? [0, 0];
        gx += dx * v;
        gy += dy * v;
      }
      const i = (y * size + x) * 4;
      data[i] = half(gx);
      data[i + 1] = half(gy);
      data[i + 2] = half(gx * gx + gy * gy);
      data[i + 3] = half(1);
    }
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.HalfFloatType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export interface Ripples {
  /** Height, previous height, and the slope along x and z. */
  readonly texture: THREE.Texture;
  /** World centre (x, z) of the pool and its size in metres. */
  readonly place: THREE.Vector3;
  /** Presses the water at a world point: radius in metres, strength about 1. */
  press(x: number, z: number, radius: number, strength: number): void;
  update(dt: number, x: number, z: number): void;
}

const MAX_PRESS = 4;

/** A pool of real ripples (the wave equation on a small grid) that travels with the camera. */
export function createRipples(renderer: THREE.WebGLRenderer, size: number, span: number): Ripples {
  const make = (): THREE.WebGLRenderTarget =>
    new THREE.WebGLRenderTarget(size, size, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
  let now = make();
  let next = make();
  const texel = span / size;
  const uniforms = {
    uPrev: { value: now.texture },
    uShift: { value: new THREE.Vector2() },
    uTexel: { value: 1 / size },
    uMetre: { value: texel },
    uPlace: { value: new THREE.Vector3(0, 0, span) },
    uPress: { value: Array.from({ length: MAX_PRESS }, () => new THREE.Vector4()) },
  };
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader:
        'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
uniform sampler2D uPrev;
uniform vec2 uShift;
uniform vec3 uPlace;
uniform vec4 uPress[${MAX_PRESS}];
uniform float uTexel, uMetre;
varying vec2 vUv;
void main() {
  vec2 uv = vUv + uShift;
  vec2 c = texture2D(uPrev, uv).rg;
  float l = texture2D(uPrev, uv - vec2(uTexel, 0.0)).r;
  float r = texture2D(uPrev, uv + vec2(uTexel, 0.0)).r;
  float b = texture2D(uPrev, uv - vec2(0.0, uTexel)).r;
  float t = texture2D(uPrev, uv + vec2(0.0, uTexel)).r;
  float h = 2.0 * c.r - c.g + 0.21 * (l + r + b + t - 4.0 * c.r);
  h = mix(h, (l + r + b + t) * 0.25, 0.012) * 0.988;
  vec2 w = uPlace.xy + (vUv - 0.5) * uPlace.z;
  for (int i = 0; i < ${MAX_PRESS}; i++) {
    vec2 d = (w - uPress[i].xy) / max(uPress[i].z, 1e-3);
    h -= uPress[i].w * exp(-dot(d, d) * 2.0);
  }
  vec2 m = abs(vUv - 0.5) * 2.0;
  h *= 1.0 - smoothstep(0.86, 1.0, max(m.x, m.y));
  gl_FragColor = vec4(h, c.r, (r - l) / (2.0 * uMetre), (t - b) / (2.0 * uMetre));
}`,
    }),
  );
  quad.frustumCulled = false;
  scene.add(quad);
  let queued = 0;
  let owed = 0;
  let placed = false;
  const step = (): void => {
    const before = renderer.getRenderTarget();
    uniforms.uPrev.value = now.texture;
    renderer.setRenderTarget(next);
    renderer.render(scene, camera);
    renderer.setRenderTarget(before);
    [now, next] = [next, now];
    uniforms.uShift.value.set(0, 0);
    for (const p of uniforms.uPress.value) p.w = 0;
    queued = 0;
  };
  return {
    get texture() {
      return now.texture;
    },
    place: uniforms.uPlace.value,
    press(x, z, radius, strength) {
      const p = uniforms.uPress.value[queued];
      if (!p) return;
      queued++;
      p.set(x, z, radius, strength);
    },
    update(dt, x, z) {
      // The pool moves by whole texels, so nothing in it is smeared.
      const nx = Math.round(x / texel) * texel;
      const nz = Math.round(z / texel) * texel;
      const place = uniforms.uPlace.value;
      if (placed) uniforms.uShift.value.set((nx - place.x) / span, (nz - place.y) / span);
      placed = true;
      place.set(nx, nz, span);
      owed = Math.min(owed + dt, 1 / 20);
      // At 60 steps a second whatever the screen does; the shift is always taken.
      let steps = Math.floor(owed * 60 + 0.01);
      if (steps === 0 && uniforms.uShift.value.lengthSq() > 0) steps = 1;
      owed = Math.max(0, owed - steps / 60);
      for (let i = 0; i < steps; i++) step();
    },
  };
}
