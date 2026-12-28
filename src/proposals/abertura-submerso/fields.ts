/**
 * Two small seamless textures made at load, no download: the slopes of a calm sea, and the net of
 * light such a sea throws on what is under it (each ray bent by those slopes, counted where it
 * lands). One field for both, so the light belongs to the water.
 */
import * as THREE from 'three';

export function waterFields(size: number): {
  waves: THREE.DataTexture;
  caustic: THREE.DataTexture;
} {
  const n = size;
  let seed = 7;
  const rnd = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  // Whole wave numbers, so the tile closes on itself; longer waves are taller.
  const waves: [number, number, number, number][] = [];
  for (let i = 0; i < 46; i++) {
    const k = 1 + Math.floor(Math.pow(rnd(), 1.7) * 13);
    const a = (rnd() - 0.5) * 2.5 + 0.5;
    const kx = Math.round(k * Math.cos(a));
    const ky = Math.round(k * Math.sin(a));
    if (kx === 0 && ky === 0) continue;
    waves.push([kx, ky, Math.pow(Math.hypot(kx, ky), -1.55), rnd() * Math.PI * 2]);
  }
  const hx = new Float32Array(n * n);
  const hy = new Float32Array(n * n);
  const h = new Float32Array(n * n);
  const tau = Math.PI * 2;
  const sin = new Float32Array(n);
  for (let i = 0; i < n; i++) sin[i] = Math.sin((i / n) * tau);
  const at = (i: number): number => sin[((i % n) + n) % n] ?? 0;
  for (const [kx, ky, a, ph] of waves) {
    const off = Math.round((ph / tau) * n);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const q = kx * x + ky * y + off;
        const c = at(q + n / 4) * a;
        const j = y * n + x;
        h[j] = (h[j] ?? 0) + at(q) * a;
        hx[j] = (hx[j] ?? 0) + c * kx;
        hy[j] = (hy[j] ?? 0) + c * ky;
      }
    }
  }
  let rms = 0;
  for (let j = 0; j < n * n; j++) rms += (hx[j] ?? 0) ** 2 + (hy[j] ?? 0) ** 2;
  rms = Math.sqrt(rms / (n * n));
  const byte = (v: number): number => Math.max(0, Math.min(255, Math.round(v)));
  const W = new Uint8Array(n * n * 4);
  const hits = new Float32Array(n * n);
  const reach = (n * 0.052) / rms;
  const S = 3;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const j = y * n + x;
      const gx = hx[j] ?? 0;
      const gy = hy[j] ?? 0;
      W.set(
        [
          byte(127.5 + (gx / rms) * 45),
          byte(127.5 + (gy / rms) * 45),
          byte(127.5 + (h[j] ?? 0) * 40),
          255,
        ],
        j * 4,
      );
      const rx = hx[y * n + ((x + 1) % n)] ?? 0;
      const ry = hy[((y + 1) % n) * n + x] ?? 0;
      for (let b = 0; b < S; b++) {
        for (let a = 0; a < S; a++) {
          const u = x + a / S + (gx + ((rx - gx) * a) / S) * reach;
          const v = y + b / S + (gy + ((ry - gy) * b) / S) * reach;
          const u0 = Math.floor(u);
          const v0 = Math.floor(v);
          const fu = u - u0;
          const fv = v - v0;
          for (const [du, dv, w] of [
            [0, 0, (1 - fu) * (1 - fv)],
            [1, 0, fu * (1 - fv)],
            [0, 1, (1 - fu) * fv],
            [1, 1, fu * fv],
          ] as const) {
            const t = ((((v0 + dv) % n) + n) % n) * n + ((((u0 + du) % n) + n) % n);
            hits[t] = (hits[t] ?? 0) + w / (S * S);
          }
        }
      }
    }
  }
  // The golden net, in the green channel: fine threads between cells, brighter where they meet,
  // dragged by the same waves so none runs straight.
  const cells = 9;
  const spots = Array.from({ length: cells * cells }, () => [rnd(), rnd()] as const);
  const net = (x: number, y: number): number => {
    const j = y * n + x;
    const u = (x / n) * cells + ((hx[j] ?? 0) / rms) * 0.17;
    const v = (y / n) * cells + ((hy[j] ?? 0) / rms) * 0.17;
    const cu = Math.floor(u);
    const cv = Math.floor(v);
    let a = 9;
    let b = 9;
    let c = 9;
    for (let dv = -1; dv <= 1; dv++) {
      for (let du = -1; du <= 1; du++) {
        const at = ((((cv + dv) % cells) + cells) % cells) * cells;
        const s = spots[at + ((((cu + du) % cells) + cells) % cells)] ?? [0, 0];
        const d = Math.hypot(cu + du + s[0] - u, cv + dv + s[1] - v);
        if (d < a) [a, b, c] = [d, a, b];
        else if (d < b) [b, c] = [d, b];
        else if (d < c) c = d;
      }
    }
    const thread = Math.exp(-Math.pow((b - a) / 0.036, 2));
    const veil = Math.exp(-(b - a) / 0.12);
    const knot = Math.exp(-Math.pow((c - a) / 0.16, 2));
    return thread * (0.5 + 0.5 * knot) + 0.11 * veil * (0.4 + knot);
  };
  const C = new Uint8Array(n * n * 4);
  for (let j = 0; j < n * n; j++) {
    const v = byte((hits[j] ?? 0) * 52);
    C.set([v, byte(net(j % n, Math.floor(j / n)) * 230), v, 255], j * 4);
  }
  const make = (d: Uint8Array): THREE.DataTexture => {
    const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, n, n);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  };
  return { waves: make(W), caustic: make(C) };
}
