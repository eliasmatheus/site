/**
 * Real-time GPU 2D shallow-water wave simulation + anisotropic wind cat's-paws tidal mirror.
 *
 * Replaces repeating Gerstner storm waves with a 2 cm film of dark coastal tidal water over
 * volcanic basalt:
 *  1) A 192x192 ping-pong FBO solves the damped 2D shallow-water wave equation around the real
 *     footprints of the basalt terrace and both submerged ring piers, responding physically to
 *     visitor pointer wakes, periodic laminar tidal swash pulses, and the astronaut's lift-off.
 *  2) Traveling low-frequency wind cat's-paws locally modulate anisotropic capillary roughness,
 *     leaving calm obsidian mirror between gusts.
 *  3) A planar reflection pass (oblique near-plane clipped at y = 0) is sampled with a 5-tap
 *     roughness-scaled vertical anisotropic filter so reflections stretch naturally like real
 *     dusk photography.
 */
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import {
  RING_PIERS,
  RING_X,
  RING_Y,
  RING_Z,
  TERRACE_OBSTACLE_R,
  TERRACE_X,
  TERRACE_Z,
  WATER_SIM_CENTER_X,
  WATER_SIM_CENTER_Z,
  WATER_SIM_SIZE,
} from './constants';

const SIM_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const SIM_FRAGMENT = /* glsl */ `
uniform sampler2D uPrev;
uniform vec2 uTexel;
uniform vec3 uDrop;      // xy: uv, z: impulse strength
uniform vec3 uPulse;     // xy: uv, z: lift-off radial impulse
uniform float uTime;
uniform float uSimStep;
varying vec2 vUv;

vec2 uvToWorld(vec2 uv) {
  return vec2(${WATER_SIM_CENTER_X.toFixed(2)}, ${WATER_SIM_CENTER_Z.toFixed(2)})
    + (uv - 0.5) * ${WATER_SIM_SIZE.toFixed(2)};
}

// Signed distance to solid obstacles emerging through y = 0 (basalt terrace + 2 ring piers).
float obstacleMask(vec2 w) {
  vec2 dT = (w - vec2(${TERRACE_X.toFixed(2)}, ${TERRACE_Z.toFixed(2)})) / vec2(1.06, 0.94);
  float terrace = length(dT) - ${TERRACE_OBSTACLE_R.toFixed(2)};
  float p0 = length(w - vec2(${RING_PIERS[0][0].toFixed(2)}, ${RING_PIERS[0][1].toFixed(2)})) - 0.34;
  float p1 = length(w - vec2(${RING_PIERS[1][0].toFixed(2)}, ${RING_PIERS[1][1].toFixed(2)})) - 0.34;
  float d = min(terrace, min(p0, p1));
  // 0 inside obstacle (waves reflect), 1 in open shallow water.
  return smoothstep(-0.08, 0.24, d);
}

void main() {
  vec4 state = texture2D(uPrev, vUv);
  float hCur = state.r * 2.0 - 1.0;
  float hPrev = state.g * 2.0 - 1.0;

  // Read 4-connected neighbors; solid obstacles act as soft reflective boundaries.
  float hL = texture2D(uPrev, vUv - vec2(uTexel.x, 0.0)).r * 2.0 - 1.0;
  float hR = texture2D(uPrev, vUv + vec2(uTexel.x, 0.0)).r * 2.0 - 1.0;
  float hD = texture2D(uPrev, vUv - vec2(0.0, uTexel.y)).r * 2.0 - 1.0;
  float hU = texture2D(uPrev, vUv + vec2(0.0, uTexel.y)).r * 2.0 - 1.0;

  vec2 w = uvToWorld(vUv);
  float open = obstacleMask(w);

  // Damped 2D shallow-water wave equation (CFL-stable c^2 = 0.21).
  float lap = (hL + hR + hD + hU) * 0.25 - hCur;
  float damping = 0.986;
  float hNext = (hCur * 2.0 - hPrev) * damping + lap * 0.84 * uSimStep;

  // Gentle organic tidal breath emanating softly around the two ring piers & stone shore.
  float dP0 = length(w - vec2(${RING_PIERS[0][0].toFixed(2)}, ${RING_PIERS[0][1].toFixed(2)}));
  float dP1 = length(w - vec2(${RING_PIERS[1][0].toFixed(2)}, ${RING_PIERS[1][1].toFixed(2)}));
  float dTerr = length((w - vec2(${TERRACE_X.toFixed(2)}, ${TERRACE_Z.toFixed(2)})) / vec2(1.06, 0.94));
  float pierBreath =
    (exp(-pow((dP0 - 0.48) / 0.24, 2.0)) * sin(uTime * 1.45) +
     exp(-pow((dP1 - 0.48) / 0.24, 2.0)) * sin(uTime * 1.45 + 1.9)) * 0.018;
  float shoreLap =
    exp(-pow((dTerr - ${(TERRACE_OBSTACLE_R + 0.18).toFixed(2)}) / 0.28, 2.0)) *
    sin(uTime * 1.05 + atan(w.y - ${TERRACE_Z.toFixed(2)}, w.x - ${TERRACE_X.toFixed(2)}) * 2.0) * 0.011;
  hNext += (pierBreath + shoreLap) * uSimStep;

  // Slow periodic laminar tidal swash rolling gently past the basalt terrace edge.
  float swashBand = exp(-pow((w.y + 5.2 - sin(uTime * 0.34) * 3.8) / 1.25, 2.0));
  hNext += swashBand * cos(uTime * 0.68 + w.x * 0.14) * 0.0065 * uSimStep;

  // Interactive visitor pointer / touch wake impulse.
  if (abs(uDrop.z) > 0.0005) {
    float r = length((vUv - uDrop.xy) * ${WATER_SIM_SIZE.toFixed(2)});
    hNext += exp(-r * r * 3.2) * uDrop.z;
  }

  // Lift-off radial pressure ring around the basalt terrace when Elias departs.
  if (abs(uPulse.z) > 0.0005) {
    float r = length((vUv - uPulse.xy) * ${WATER_SIM_SIZE.toFixed(2)});
    hNext += exp(-pow((r - 2.35) / 0.55, 2.0)) * uPulse.z;
  }

  // Soft absorbing border so waves never bounce harshly off the simulation box edges.
  vec2 edgeDist = min(vUv, 1.0 - vUv);
  float border = smoothstep(0.0, 0.09, min(edgeDist.x, edgeDist.y));
  hNext = clamp(hNext * open * border, -0.95, 0.95);

  gl_FragColor = vec4(hNext * 0.5 + 0.5, hCur * 0.5 + 0.5, open, 1.0);
}`;

const WATER_VERTEX = /* glsl */ `
uniform mat4 textureMatrix;
varying vec4 vProj;
varying vec3 vWorld;
varying vec4 vClip;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vProj = textureMatrix * vec4(position, 1.0);
  vClip = projectionMatrix * viewMatrix * wp;
  gl_Position = vClip;
}`;

const WATER_FRAGMENT = /* glsl */ `
uniform sampler2D tDiffuse;
uniform sampler2D uWaveSim;
uniform vec2 uWaveTexel;
uniform float uTime;
uniform float uChurch;
uniform float uRingGain;
uniform float uReduced;
uniform vec3 uFogColor;
uniform float uFogDensity;
varying vec4 vProj;
varying vec3 vWorld;
varying vec4 vClip;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + 1.0), f.x),
    f.y
  );
}

// Smooth multi-scale wind-gust envelope ("cat's-paws") traveling slowly across the mirror.
float gustField(vec2 p, float t) {
  vec2 w1 = p * 0.065 - vec2(t * 0.032, t * 0.018);
  vec2 w2 = mat2(0.82, 0.57, -0.57, 0.82) * p * 0.14 - vec2(t * 0.055, -t * 0.022);
  float g = noise2(w1) * 0.65 + noise2(w2) * 0.35;
  return smoothstep(0.36, 0.76, g);
}

// Fine anisotropic capillary ripples driven strictly by local wind gusts (never uniform bumps).
vec2 capillarySlope(vec2 p, float t, float distFade) {
  vec2 q1 = p * vec2(1.35, 2.3) - vec2(t * 0.24, t * 0.38);
  vec2 q2 = mat2(0.76, 0.65, -0.65, 0.76) * p * vec2(2.8, 4.4) - vec2(-t * 0.31, t * 0.46);
  float eps = 0.08;
  float n0 = noise2(q1) * 0.62 + noise2(q2) * 0.38;
  float nx = noise2(q1 + vec2(eps, 0.0)) * 0.62 + noise2(q2 + vec2(eps, 0.0)) * 0.38;
  float nz = noise2(q1 + vec2(0.0, eps)) * 0.62 + noise2(q2 + vec2(0.0, eps)) * 0.38;
  return vec2(nx - n0, nz - n0) / eps * distFade;
}

void main() {
  vec3 toCam = cameraPosition - vWorld;
  float dist = length(toCam);
  vec3 viewDir = toCam / max(dist, 0.001);
  vec2 p = vWorld.xz;

  // 1. Sample real-time GPU 2D shallow-water simulation gradient inside the active basin.
  vec2 simUv = (p - vec2(${WATER_SIM_CENTER_X.toFixed(2)}, ${WATER_SIM_CENTER_Z.toFixed(2)})) / ${WATER_SIM_SIZE.toFixed(2)} + 0.5;
  vec2 simSlope = vec2(0.0);
  float simOpen = 1.0;
  if (simUv.x > 0.02 && simUv.x < 0.98 && simUv.y > 0.02 && simUv.y < 0.98) {
    vec4 c0 = texture2D(uWaveSim, simUv);
    float hL = texture2D(uWaveSim, simUv - vec2(uWaveTexel.x, 0.0)).r;
    float hR = texture2D(uWaveSim, simUv + vec2(uWaveTexel.x, 0.0)).r;
    float hD = texture2D(uWaveSim, simUv - vec2(0.0, uWaveTexel.y)).r;
    float hU = texture2D(uWaveSim, simUv + vec2(0.0, uWaveTexel.y)).r;
    float boxFade = smoothstep(0.02, 0.14, min(min(simUv.x, 1.0 - simUv.x), min(simUv.y, 1.0 - simUv.y)));
    simSlope = vec2(hR - hL, hU - hD) * 7.8 * boxFade;
    simOpen = c0.b;
  }

  // 2. Traveling wind cat's-paws: patches of fine capillary shimmer drifting over obsidian glass.
  float t = uReduced > 0.5 ? 1.8 : uTime;
  float gust = gustField(p, t);
  // Filter fine capillaries cleanly with distance so the horizon never aliases or sparkles.
  float capFade = 1.0 - smoothstep(14.0, 68.0, dist);
  vec2 cap = capillarySlope(p, t, capFade) * (0.022 + 0.072 * gust);

  // Subtle ultra-long laminar tidal breathing across the flat shelf.
  float slowSwell = cos(p.y * 0.24 - t * 0.42 + p.x * 0.08) * 0.012 * (1.0 - smoothstep(25.0, 90.0, dist));
  vec2 totalSlope = simSlope + cap + vec2(0.0, slowSwell);
  vec3 normal = normalize(vec3(-totalSlope.x, 1.0, -totalSlope.y));

  // Local optical roughness: near-mirror glass between wind gusts, softer frosted shimmer inside gusts.
  float distRough = smoothstep(16.0, 95.0, dist) * 0.22;
  float roughness = clamp(0.036 + 0.16 * gust + length(simSlope) * 0.32 + distRough, 0.03, 0.36);

  // 3. Planar reflection with 7-tap roughness-driven vertical anisotropic blur.
  vec2 mirrorUv = vProj.xy / max(vProj.w, 0.0001);
  vec2 distort = vec2(-totalSlope.x * 0.26, -totalSlope.y * 0.58) / (1.0 + dist * 0.016);
  distort *= 0.06 / (0.06 + length(distort));
  vec2 baseUv = clamp(mirrorUv + distort, vec2(0.003), vec2(0.997));

  float blurY = (0.0026 + roughness * 0.032) / (1.0 + dist * 0.011);
  float blurX = blurY * 0.26;
  vec3 refl = texture2D(tDiffuse, baseUv).rgb * 0.26;
  refl += texture2D(tDiffuse, clamp(baseUv + vec2(blurX, blurY), vec2(0.003), vec2(0.997))).rgb * 0.19;
  refl += texture2D(tDiffuse, clamp(baseUv - vec2(blurX, blurY), vec2(0.003), vec2(0.997))).rgb * 0.19;
  refl += texture2D(tDiffuse, clamp(baseUv + vec2(-blurX, blurY * 2.1), vec2(0.003), vec2(0.997))).rgb * 0.12;
  refl += texture2D(tDiffuse, clamp(baseUv + vec2(blurX, -blurY * 2.1), vec2(0.003), vec2(0.997))).rgb * 0.12;
  refl += texture2D(tDiffuse, clamp(baseUv + vec2(0.0, blurY * 3.4), vec2(0.003), vec2(0.997))).rgb * 0.06;
  refl += texture2D(tDiffuse, clamp(baseUv - vec2(0.0, blurY * 3.4), vec2(0.003), vec2(0.997))).rgb * 0.06;

  // 4. Physical Schlick Fresnel: keeps deep wet basalt visible at steep angles, glass mirror at grazing angles.
  float ndotv = clamp(dot(normal, viewDir), 0.02, 1.0);
  float fresnel = 0.04 + 0.96 * pow(1.0 - ndotv, 4.4) / (1.0 + 1.8 * roughness * roughness);
  // Subtle optical floor so shallow water over wet black basalt always carries faint vertical reflection.
  float fr = mix(0.24, 0.96, fresnel);

  // Shallow submerged volcanic basalt floor showing faintly near the terrace and foreground.
  float bedGrain = noise2(p * 3.4) * 0.55 + noise2(p * 11.2) * 0.45;
  vec3 deepBed = vec3(0.008, 0.013, 0.021) * (0.7 + 0.6 * bedGrain);
  vec3 col = mix(deepBed, refl, fr);

  // 5. Specular tungsten column glint from the architectural ring along the wet mirror facets.
  vec3 ringPos = vec3(${RING_X.toFixed(2)}, ${RING_Y.toFixed(2)}, ${RING_Z.toFixed(2)});
  vec3 toRing = ringPos - vWorld;
  float rDist = length(toRing);
  vec3 lDir = toRing / max(rDist, 0.01);
  vec3 halfV = normalize(lDir + viewDir);
  float specExp = mix(240.0, 26.0, roughness * 2.6);
  float ringSpec = pow(max(dot(normal, halfV), 0.0), specExp) * (0.35 + 0.65 * gust);
  float rAtten = 1.0 / (1.0 + rDist * rDist * 0.0045);
  vec3 ringTint = mix(vec3(1.0, 0.52, 0.24), vec3(0.58, 0.84, 1.08), uChurch);
  col += ringTint * ringSpec * rAtten * 1.45 * uRingGain;

  // 6. Delicate contact meniscus rim where shallow water meets the basalt terrace & ring piers.
  vec2 dT = (p - vec2(${TERRACE_X.toFixed(2)}, ${TERRACE_Z.toFixed(2)})) / vec2(1.06, 0.94);
  float shoreD = length(dT) - ${TERRACE_OBSTACLE_R.toFixed(2)};
  float shoreRim = exp(-abs(shoreD) * 7.5) * smoothstep(-0.25, 0.08, shoreD);
  float p0D = length(p - vec2(${RING_PIERS[0][0].toFixed(2)}, ${RING_PIERS[0][1].toFixed(2)})) - 0.28;
  float p1D = length(p - vec2(${RING_PIERS[1][0].toFixed(2)}, ${RING_PIERS[1][1].toFixed(2)})) - 0.28;
  float pierRim = exp(-abs(p0D) * 6.5) + exp(-abs(p1D) * 6.5);
  float waveContact = clamp(length(simSlope) * 2.4, 0.0, 1.0);
  col += vec3(0.24, 0.31, 0.39) * shoreRim * (0.14 + 0.24 * waveContact);
  col += ringTint * pierRim * (0.28 + 0.32 * waveContact) * uRingGain;
  // Slightly darken water right under the overhanging basalt edge (real contact AO).
  col *= 0.72 + 0.28 * simOpen;

  // 7. Gentle highlight control in the lowest foreground so headline typography stays effortless to read.
  vec2 ndc = vClip.xy / max(vClip.w, 0.0001);
  float copyZone = 1.0 - smoothstep(-0.78, -0.22, ndc.y);
  col *= 1.0 - copyZone * 0.34;

  // 8. Seamless atmospheric horizon melt: blends water completely into sky mist at the horizon.
  float fog = dist * uFogDensity * 1.15;
  float fogAmt = 1.0 - exp(-fog * fog);
  float horizonBlend = smoothstep(55.0, 195.0, dist);
  col = mix(col, uFogColor, max(fogAmt, horizonBlend));

  gl_FragColor = vec4(col, 1.0);
}`;

export interface TidalMirrorWater {
  group: THREE.Group;
  /** Injects a physical wave impulse at a world XZ coordinate (pointer wake or event). */
  disturb(worldX: number, worldZ: number, strength: number): void;
  /** Triggers an expanding radial shockwave around the basalt terrace (on astronaut lift-off). */
  triggerLiftPulse(): void;
  /** Advances the GPU 2D wave simulation and updates water shader uniforms. */
  update(opts: {
    renderer: THREE.WebGLRenderer;
    camera: THREE.Camera;
    time: number;
    dt: number;
    church: number;
    ringGain: number;
    fogColor: THREE.Color;
    fogDensity: number;
  }): void;
  dispose(): void;
}

export function createTidalMirrorWater(
  renderer: THREE.WebGLRenderer,
  mobile: boolean,
  reduced: boolean,
): TidalMirrorWater {
  const group = new THREE.Group();
  group.name = 'tidal-mirror-water';

  // 1. Real-time GPU 2D Shallow-Water Wave Simulation (ping-pong FBO).
  const simSize = mobile ? 144 : 192;
  const supportsHalfFloat =
    renderer.extensions.has('EXT_color_buffer_half_float') ||
    renderer.extensions.has('EXT_color_buffer_float');
  const targetOpts: THREE.RenderTargetOptions = {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: supportsHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
    depthBuffer: false,
    stencilBuffer: false,
  };
  let rtA = new THREE.WebGLRenderTarget(simSize, simSize, targetOpts);
  let rtB = new THREE.WebGLRenderTarget(simSize, simSize, targetOpts);

  // Initialize both ping-pong buffers to neutral flat water (0.5 = height 0).
  const initScene = new THREE.Scene();
  const simCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const initMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.5, 1.0) });
  const initQuad = new THREE.Mesh(quadGeo, initMat);
  initScene.add(initQuad);

  const prevTarget = renderer.getRenderTarget();
  renderer.setRenderTarget(rtA);
  renderer.render(initScene, simCam);
  renderer.setRenderTarget(rtB);
  renderer.render(initScene, simCam);
  renderer.setRenderTarget(prevTarget);
  initMat.dispose();

  const simUniforms = {
    uPrev: { value: rtA.texture },
    uTexel: { value: new THREE.Vector2(1 / simSize, 1 / simSize) },
    uDrop: { value: new THREE.Vector3(0.5, 0.5, 0) },
    uPulse: { value: new THREE.Vector3(0.5, 0.5, 0) },
    uTime: { value: 0 },
    uSimStep: { value: 1 },
  };
  const simMat = new THREE.ShaderMaterial({
    vertexShader: SIM_VERTEX,
    fragmentShader: SIM_FRAGMENT,
    uniforms: simUniforms,
    depthTest: false,
    depthWrite: false,
  });
  const simScene = new THREE.Scene();
  simScene.add(new THREE.Mesh(quadGeo, simMat));

  // 2. Planar reflection plane using Three.js Reflector (exact oblique near-plane clip at y = 0).
  const waterUniforms = {
    textureMatrix: { value: null },
    tDiffuse: { value: null },
    color: { value: null },
    uWaveSim: { value: rtA.texture },
    uWaveTexel: { value: new THREE.Vector2(1 / simSize, 1 / simSize) },
    uTime: { value: 0 },
    uChurch: { value: 0 },
    uRingGain: { value: 1 },
    uReduced: { value: reduced ? 1 : 0 },
    uFogColor: { value: new THREE.Color(0x101721) },
    uFogDensity: { value: 0.011 },
  };

  const planeGeo = new THREE.PlaneGeometry(420, 420, 1, 1);
  const mirror = new Reflector(planeGeo, {
    textureWidth: mobile ? 384 : 800,
    textureHeight: mobile ? 448 : 500,
    multisample: 0,
    shader: {
      name: 'NeonTidalMirror',
      uniforms: waterUniforms,
      vertexShader: WATER_VERTEX,
      fragmentShader: WATER_FRAGMENT,
    },
  });
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.set(0, 0, -45);
  group.add(mirror);

  const mirrorMat = mirror.material as THREE.ShaderMaterial;
  let pendingDropX = 0.5;
  let pendingDropY = 0.5;
  let pendingDropAmt = 0;
  let pulseEnergy = 0;

  const worldToSimUv = (wx: number, wz: number): [number, number] | null => {
    const u = (wx - WATER_SIM_CENTER_X) / WATER_SIM_SIZE + 0.5;
    const v = (wz - WATER_SIM_CENTER_Z) / WATER_SIM_SIZE + 0.5;
    if (u < 0.04 || u > 0.96 || v < 0.04 || v > 0.96) return null;
    return [u, v];
  };

  return {
    group,
    disturb(wx, wz, strength) {
      if (reduced) return;
      const uv = worldToSimUv(wx, wz);
      if (!uv) return;
      pendingDropX = uv[0];
      pendingDropY = uv[1];
      pendingDropAmt = THREE.MathUtils.clamp(strength, -0.32, 0.32);
    },
    triggerLiftPulse() {
      if (reduced) return;
      pulseEnergy = 0.34;
    },
    update({ renderer: gl, camera, time, dt, church, ringGain, fogColor, fogDensity }) {
      // Keep the water sheet centered under the camera on XZ while staying strictly at y = 0.
      mirror.position.set(camera.position.x, 0, camera.position.z - 40);

      // Step the GPU 2D shallow-water simulation (fixed sub-step stability, skipped when reduced).
      if (!reduced) {
        const terraceUv = worldToSimUv(TERRACE_X, TERRACE_Z) ?? [0.5, 0.5];
        simUniforms.uPrev.value = rtA.texture;
        simUniforms.uTime.value = time;
        simUniforms.uSimStep.value = THREE.MathUtils.clamp(dt * 60, 0.35, 1.35);
        simUniforms.uDrop.value.set(pendingDropX, pendingDropY, pendingDropAmt);
        simUniforms.uPulse.value.set(terraceUv[0], terraceUv[1], pulseEnergy);
        pendingDropAmt = 0;
        pulseEnergy *= Math.exp(-dt * 9.0);
        if (pulseEnergy < 0.002) pulseEnergy = 0;

        const savedTarget = gl.getRenderTarget();
        const savedAutoClear = gl.autoClear;
        gl.autoClear = true;
        gl.setRenderTarget(rtB);
        gl.render(simScene, simCam);
        gl.setRenderTarget(savedTarget);
        gl.autoClear = savedAutoClear;

        // Swap ping-pong buffers.
        const tmp = rtA;
        rtA = rtB;
        rtB = tmp;
      }

      const u = mirrorMat.uniforms;
      if (u['uWaveSim']) u['uWaveSim'].value = rtA.texture;
      if (u['uTime']) u['uTime'].value = time;
      if (u['uChurch']) u['uChurch'].value = church;
      if (u['uRingGain']) u['uRingGain'].value = ringGain;
      if (u['uFogColor']) (u['uFogColor'].value as THREE.Color).copy(fogColor);
      if (u['uFogDensity']) u['uFogDensity'].value = fogDensity;
    },
    dispose() {
      rtA.dispose();
      rtB.dispose();
      quadGeo.dispose();
      simMat.dispose();
      planeGeo.dispose();
      mirror.dispose();
    },
  };
}
