/**
 * The load's way: a thin line of light down the axis of each piece a load passes through, from
 * where it starts to the rock, growing piece by piece and pulsing as it goes. One look for the
 * whole trip: the church's frame (stages/structures.ts) and the bridge of Inside and out
 * (stages/bridge-load.ts) draw it with the same program, so it compiles once.
 *
 * The contract:
 * - Draw it with a THREE.InstancedMesh of a unit XY PlaneGeometry (createLoadLine builds it), one
 *   instance per segment. Each matrix puts the segment's centre at its middle and turns local +Y
 *   towards the loaded end (where the light comes from), scaled (1, length, 1).
 * - An InstancedBufferAttribute `aLoad` per segment: 0 hides it, 1 is the first lit, 2 the
 *   second... `uLoadFill` is the progress in steps (1.5: the first done, the second half way).
 * - Optional `aCover` per segment: how far (m) the line is drawn towards the camera to show
 *   through its own piece (about half the section's diagonal). 0, or absent, uses `uCover`.
 * - The uniforms are passed by reference: animate the same objects in flight. `uLoadOn` (0 to 1)
 *   only dims the light; hide the mesh (`visible = false`) when it is near 0, or it still costs
 *   its draw call.
 * - The vertices are moved in the shader, so frustumCulled must stay false; renderOrder 6 puts it
 *   over the rest of the frame (createLoadLine sets both).
 *
 * Owner: Astra (the church, round r2); options and createLoadLine by Opus for the bridge.
 */
import * as THREE from 'three';

export interface LoadUniforms {
  uLoadOn: { value: number };
  uLoadFill: { value: number };
  uTime: { value: number };
}

export interface LoadOptions {
  /** Drawn this far (m) towards the camera, through the piece's cover. Default 0.58 (the church). */
  cover?: number;
  /** Half width as a share of the distance (m per m). Default 0.021. */
  width?: number;
  /** Half width never below this (m). Default 0.15. */
  minWidth?: number;
  /** The core's colour (linear, HDR). Default the church's orange, (4, 0.68, 0.022). */
  color?: THREE.Color;
  /** The halo's colour (linear, HDR). Default (1.65, 0.16, 0.002). */
  halo?: THREE.Color;
}

/** The core of the line, linear HDR: the church's orange, the same wherever the load is shown. */
export const LOAD_CORE = new THREE.Color(4, 0.68, 0.022);
const LOAD_HALO = new THREE.Color(1.65, 0.16, 0.002);

/** The material of the load's way (see the contract above). */
export function createLoadMaterial(
  { uLoadOn, uLoadFill, uTime }: LoadUniforms,
  opts: LoadOptions = {},
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uLoadOn,
      uLoadFill,
      uTime,
      uCover: { value: opts.cover ?? 0.58 },
      uWidth: { value: opts.width ?? 0.021 },
      uMinWidth: { value: opts.minWidth ?? 0.15 },
      uCore: { value: (opts.color ?? LOAD_CORE).clone() },
      uHalo: { value: (opts.halo ?? LOAD_HALO).clone() },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    depthTest: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute float aLoad;
      attribute float aCover;
      uniform float uLoadFill;
      uniform float uCover;
      uniform float uWidth;
      uniform float uMinWidth;
      varying vec2 vStrip;
      varying float vStep;
      void main() {
        float fill = clamp(uLoadFill - aLoad + 1.0, 0.0, 1.0);
        #ifdef USE_INSTANCING
          mat4 mv = modelViewMatrix * instanceMatrix;
        #else
          mat4 mv = modelViewMatrix;
        #endif
        vec3 start = (mv * vec4(0.0, 0.5, 0.0, 1.0)).xyz;
        vec3 end = start - mv[1].xyz * fill;
        if (aLoad < 0.5 || fill <= 0.0 || max(-start.z, -end.z) < 0.05) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        // Clip before projecting. The camera can fly under a longitudinal beam.
        if (start.z > -0.05) start = mix(start, end, (-0.05 - start.z) / (end.z - start.z));
        if (end.z > -0.05) end = mix(end, start, (-0.05 - end.z) / (start.z - end.z));
        vec2 d = end.xy / -end.z - start.xy / -start.z;
        vec2 normal = vec2(-d.y, d.x) / max(length(d), 0.00001);
        float t = 0.5 - position.y;
        vec3 p = mix(start, end, t);
        // Fixed angular width keeps the core readable across distant frames.
        p.xy += normal * position.x * 2.0 * max(uMinWidth, -p.z * uWidth);
        // Bias through the piece's cover, while nearer objects still occlude it.
        float cover = aCover > 0.0 ? aCover : uCover;
        p *= max(0.1, 1.0 - cover / max(0.01, -p.z));
        gl_Position = projectionMatrix * vec4(p, 1.0);
        vStrip = vec2(position.x * 2.0, t * fill);
        vStep = aLoad;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uLoadOn;
      uniform float uTime;
      uniform vec3 uCore;
      uniform vec3 uHalo;
      varying vec2 vStrip;
      varying float vStep;
      void main() {
        float x = abs(vStrip.x);
        float pulse = 0.86 + 0.14 * cos((vStep + vStrip.y) * 6.283 - uTime * 4.0);
        float core = 1.0 - smoothstep(0.025, 0.115, x);
        float halo = exp(-5.0 * x) * (1.0 - x);
        vec3 light = uCore * core + uHalo * halo;
        gl_FragColor = vec4(light * pulse * uLoadOn, 1.0);
      }`,
  });
}

/** One piece of the way: the light runs from `from` (the loaded end) to `to`. */
export interface LoadSegment {
  from: THREE.Vector3;
  to: THREE.Vector3;
  /** Its own cover (m), instead of the material's. */
  cover?: number;
}

export interface LoadLine {
  /** Add it to the stage's group; it is already set up (instanced, not culled, renderOrder 6). */
  mesh: THREE.InstancedMesh;
  /** Lays out the segments (at most the capacity), all hidden until `setLoads`. */
  setSegments(segments: readonly LoadSegment[]): void;
  /** The step of each segment (0 hides it, 1 first...); missing entries are 0. */
  setLoads(loads: ArrayLike<number>): void;
}

const Y = new THREE.Vector3(0, 1, 0);

/**
 * The line, ready to draw: `segments` up front, or a capacity to lay out later with setSegments.
 * The uniforms and options are those of createLoadMaterial.
 */
export function createLoadLine(
  segments: readonly LoadSegment[] | number,
  uniforms: LoadUniforms,
  opts: LoadOptions = {},
): LoadLine {
  const capacity = typeof segments === 'number' ? segments : segments.length;
  const geo = new THREE.PlaneGeometry();
  const load = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1);
  const cover = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1);
  geo.setAttribute('aLoad', load);
  geo.setAttribute('aCover', cover);
  const mesh = new THREE.InstancedMesh(geo, createLoadMaterial(uniforms, opts), capacity);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const dir = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const line: LoadLine = {
    mesh,
    setSegments(list) {
      const n = Math.min(capacity, list.length);
      for (let i = 0; i < n; i++) {
        const sg = list[i];
        if (!sg) continue;
        dir.subVectors(sg.from, sg.to);
        const len = dir.length();
        q.setFromUnitVectors(Y, len > 1e-6 ? dir.divideScalar(len) : Y);
        m.compose(mid.addVectors(sg.from, sg.to).multiplyScalar(0.5), q, sc.set(1, len, 1));
        mesh.setMatrixAt(i, m);
        cover.setX(i, sg.cover ?? 0);
        load.setX(i, 0);
      }
      for (let i = n; i < capacity; i++) load.setX(i, 0);
      mesh.count = Math.max(1, n);
      mesh.instanceMatrix.needsUpdate = true;
      cover.needsUpdate = true;
      load.needsUpdate = true;
    },
    setLoads(loads) {
      for (let i = 0; i < capacity; i++) load.setX(i, loads[i] ?? 0);
      load.needsUpdate = true;
    },
  };
  if (typeof segments !== 'number') line.setSegments(segments);
  return line;
}
