/**
 * The AI scale, in flight on the way to the planet: four beats, each one a size up. A pulse of
 * pink writes a line, then a block, then a whole file, then several files tied together by one
 * feature, each faster than the last. At the last beat his lamp goes out and the light runs on
 * without him (core/bands.ts, lampOutAt and trailHeadAt). The names (Tabnine, Copilot, Cursor,
 * Claude Code) are only words, in the captions (core/copy.ts).
 *
 * The code is abstract: bars where the tokens are, never real code.
 *
 * Owner: Opus.
 */
import * as THREE from 'three';
import { knotIndex } from '../core/journey';
import type { StageModule } from '../core/stage';

const PINK = new THREE.Color('#ff5391');

const VERTEX = /* glsl */ `
attribute float aOrder;
varying float vOrder;
void main() {
  vOrder = aOrder;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`;

const FRAGMENT = /* glsl */ `
uniform float uProgress, uOpacity;
uniform vec3 uColor;
varying float vOrder;
void main() {
  if (uProgress <= vOrder) discard;
  // The newest tokens burn hottest: the pulse that writes them.
  float head = exp(-(uProgress - vOrder) * 28.0);
  gl_FragColor = vec4(uColor * (0.75 + 2.6 * head) * uOpacity, 1.0);
}`;

/** Pseudo random, the same every visit. */
function rng(seed: number): () => number {
  let r = seed;
  return () => {
    r = (r * 16807) % 2147483647;
    return r / 2147483647;
  };
}

interface Bar {
  x: number;
  y: number;
  w: number;
}

/** Lines of code as bars: indents, a few tokens each. Top left at (0, 0), lines going down. */
function lines(n: number, lh: number, width: number, seed: number): Bar[] {
  const r = rng(seed);
  const out: Bar[] = [];
  let indent = 0;
  for (let i = 0; i < n; i++) {
    if (i > 0 && r() < 0.12) continue; // a blank line
    indent = Math.max(0, Math.min(3, indent + (r() < 0.3 ? 1 : 0) - (r() < 0.3 ? 1 : 0)));
    let x = indent * lh * 1.6;
    const tokens = 1 + Math.floor(r() * 5);
    for (let t = 0; t < tokens && x < width; t++) {
      const w = Math.min(width - x, lh * (0.8 + r() * 3.2));
      out.push({ x, y: -i * lh, w });
      x += w + lh * 0.45;
    }
  }
  return out;
}

/** One beat: bars written in order, plus optional frames (files) and links. */
function beat(
  bars: Bar[],
  barH: number,
  frames: THREE.Vector4[],
  links: [THREE.Vector3, THREE.Vector3][],
): { object: THREE.Group; set(progress: number, opacity: number): void } {
  const object = new THREE.Group();
  const uniforms = {
    uProgress: { value: 0 },
    uOpacity: { value: 0 },
    uColor: { value: PINK.clone() },
  };
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0),
    new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    bars.length,
  );
  const order = new Float32Array(bars.length);
  const m = new THREE.Matrix4();
  bars.forEach((b, i) => {
    m.makeScale(b.w, barH, 1).setPosition(b.x, b.y, 0);
    mesh.setMatrixAt(i, m);
    order[i] = (i + 0.5) / bars.length;
  });
  mesh.geometry.setAttribute('aOrder', new THREE.InstancedBufferAttribute(order, 1));
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  object.add(mesh);

  const lineMat = new THREE.LineBasicMaterial({
    color: PINK,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const pts: THREE.Vector3[] = [];
  for (const f of frames) {
    // x, y (top left), w, h
    const a = new THREE.Vector3(f.x, f.y, 0);
    const b = new THREE.Vector3(f.x + f.z, f.y, 0);
    const c = new THREE.Vector3(f.x + f.z, f.y - f.w, 0);
    const d = new THREE.Vector3(f.x, f.y - f.w, 0);
    pts.push(a, b, b, c, c, d, d, a);
  }
  for (const [a, b] of links) pts.push(a, b);
  if (pts.length) {
    const seg = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), lineMat);
    seg.renderOrder = 6;
    seg.frustumCulled = false;
    object.add(seg);
  }
  return {
    object,
    set(progress, opacity) {
      uniforms.uProgress.value = progress;
      uniforms.uOpacity.value = opacity;
      lineMat.opacity = opacity * Math.min(1, progress * 3) * 0.8;
      object.visible = opacity > 0.003;
    },
  };
}

export const scale: StageModule = {
  id: 'scale',
  owner: 'opus',
  create({ mobile }) {
    const group = new THREE.Group();
    const rig = new THREE.Group();
    rig.scale.setScalar(mobile ? 0.55 : 1);
    group.add(rig);

    // 1. A line.
    const line = beat(lines(1, 0.2, 2.6, 7), 0.07, [], []);
    line.object.position.set(-1.3, 0, 0);
    // 2. A block.
    const block = beat(lines(9, 0.2, 2.8, 11), 0.07, [], []);
    block.object.position.set(-1.4, 0.9, 0);
    // 3. A file.
    const fileBars = lines(26, 0.13, 2.6, 19).map((b) => ({ ...b, x: b.x + 0.2, y: b.y - 0.35 }));
    const file = beat(fileBars, 0.045, [new THREE.Vector4(0, 0, 3, 4)], []);
    file.object.position.set(-1.5, 2, 0);
    // 4. A feature: five files tied by one change.
    const featureBars: Bar[] = [];
    const featureFrames: THREE.Vector4[] = [];
    const centres: THREE.Vector3[] = [];
    const spots = [
      [-4.2, 1.6],
      [-1.4, 2.6],
      [1.4, 2.6],
      [4.2, 1.6],
      [0, -0.6],
    ];
    spots.forEach(([x = 0, y = 0], i) => {
      const fx = x - 1.1;
      const fy = y + 1.4;
      featureFrames.push(new THREE.Vector4(fx, fy, 2.2, 2.8));
      centres.push(new THREE.Vector3(x, y, 0));
      for (const b of lines(16, 0.12, 1.9, 31 + i * 7)) {
        featureBars.push({ x: fx + 0.15 + b.x, y: fy - 0.3 + b.y, w: b.w });
      }
    });
    // Written all at once, not file by file: sort the bars by line, across the files.
    featureBars.sort((a, b) => b.y - a.y);
    const hub = centres[4] ?? new THREE.Vector3();
    const links = centres.slice(0, 4).map((c): [THREE.Vector3, THREE.Vector3] => [hub, c]);
    const feature = beat(featureBars, 0.04, featureFrames, links);
    feature.object.position.set(-1.2, 0, -4);

    const beats = [line, block, file, feature];
    for (const b of beats) rig.add(b.object);

    const at = [
      knotIndex('rigor') + 0.45,
      knotIndex('scale') - 0.25,
      knotIndex('scale') + 0.15,
      knotIndex('scale') + 0.55,
    ];
    const smooth = THREE.MathUtils.smoothstep;
    const place = new THREE.Vector3();
    return {
      group,
      update(f) {
        const k = f.k;
        const first = at[0] ?? 0;
        const last = at[3] ?? 0;
        group.visible = k > first - 0.3 && k < last + 0.6;
        if (!group.visible) return;
        place.set(mobile ? 0 : 2.3, mobile ? 2.2 : 0.3, mobile ? -10 : -9);
        rig.position.copy(place.applyQuaternion(f.camera.quaternion).add(f.camera.position));
        rig.quaternion.copy(f.camera.quaternion);
        beats.forEach((b, i) => {
          const t = at[i] ?? 0;
          const next = at[i + 1];
          // Each beat is written faster than the one before.
          const write = 0.16 - i * 0.03;
          const progress = smooth(k, t - write, t + 0.02);
          const on = smooth(k, t - write - 0.06, t - write);
          const off =
            next === undefined ? 1 - smooth(k, t + 0.2, t + 0.5) : 1 - smooth(k, next - 0.1, next);
          b.set(progress, on * off);
          // The one before steps back as the next one comes: a ladder.
          const back = next === undefined ? 0 : smooth(k, next - 0.15, next);
          b.object.position.z = (i === 3 ? -4 : 0) - back * 3;
        });
      },
    };
  },
};
