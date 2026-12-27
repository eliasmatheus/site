/**
 * Real-time GPU 2D shallow-water wave simulation + anisotropic wind cat's-paws tidal mirror.
 *
 * Upgraded for R2:
 *  - 256x256 ping-pong wave-equation FBO on desktop (160x160 on mobile) for silky-smooth,
 *    high-definition interactive pointer wakes and physical diffraction around the organic
 *    volcanic outcrop and both massive submerged concrete portal piers.
 *  - 960x600 planar reflection pass (420x500 mobile) with 7-tap roughness-scaled vertical
 *    anisotropic blur and traveling wind cat's-paws over dark tidal glass.
 */
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import {
  PORTAL_LIGHT_Y,
  PORTAL_PIERS,
  PORTAL_X,
  PORTAL_Z,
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
uniform vec3 uDrop;      // xy: uv, z: pointer wake impulse strength
uniform vec3 uPulse;     // xy: uv, z: lift-off radial impulse
uniform float uTime;
uniform float uSimStep;
varying vec2 vUv;

vec2 uvToWorld(vec2 uv) {
  return vec2(${WATER_SIM_CENTER_X.toFixed(2)}, ${WATER_SIM_CENTER_Z.toFixed(2)})
    + (uv - 0.5) * ${WATER_SIM_SIZE.toFixed(2)};
}

// Signed distance to solid obstacles emerging through y = 0 (organic outcrop + 2 concrete piers).
float obstacleMask(vec2 w) {
  vec2 dT = (w - vec2(${TERRACE_X.toFixed(2)}, ${TERRACE_Z.toFixed(2)})) / vec2(1.06, 0.94);
  float terrace = length(dT) - ${TERRACE_OBSTACLE_R.toFixed(2)};
  vec2 p0 = abs(w - vec2(${PORTAL_PIERS[0][0].toFixed(2)}, ${PORTAL_PIERS[0][1].toFixed(2)})) - vec2(0.55, 0.82);
  float pier0 = length(max(p0, 0.0)) + min(max(p0.x, p0.y), 0.0) - 0.22;
  vec2 p1 = abs(w - vec2(${PORTAL_PIERS[1][0].toFixed(2)}, ${PORTAL_PIERS[1][1].toFixed(2)})) - vec2(0.55, 0.82);
  float pier1 = length(max(p1, 0.0)) + min(max(p1.x, p1.y), 0.0) - 0.22;
  float d = min(terrace, min(pier0, pier1));
  return smoothstep(-0.14, 0.32, d);
}

void main() {
  vec4 state = texture2D(uPrev, vUv);
  float hCur = state.r * 2.0 - 1.0;
  float hPrev = state.g * 2.0 - 1.0;

  float hL = texture2D(uPrev, vUv - vec2(uTexel.x, 0.0)).r * 2.0 - 1.0;
  float hR = texture2D(uPrev, vUv + vec2(uTexel.x, 0.0)).r * 2.0 - 1.0;
  float hD = texture2D(uPrev, vUv - vec2(0.0, uTexel.y)).r * 2.0 - 1.0;
  float hU = texture2D(uPrev, vUv + vec2(0.0, uTexel.y)).r * 2.0 - 1.0;

  vec2 w = uvToWorld(vUv);
  float open = obstacleMask(w);

  // Strictly CFL-stable damped 2D shallow-water wave equation (zero Nyquist checkerboard ringing).
  float avgN = (hL + hR + hD + hU) * 0.25;
  float lap = avgN - hCur;
  float smoothCur = mix(hCur, avgN, 0.035);
  float damping = 0.986;
  float hNext = (smoothCur * 2.0 - hPrev) * damping + lap * 0.62 * uSimStep;

  // Gentle breathing tidal lap radiating softly around the two concrete piers & volcanic shoreline.
  float dP0 = length(w - vec2(${PORTAL_PIERS[0][0].toFixed(2)}, ${PORTAL_PIERS[0][1].toFixed(2)}));
  float dP1 = length(w - vec2(${PORTAL_PIERS[1][0].toFixed(2)}, ${PORTAL_PIERS[1][1].toFixed(2)}));
  float dTerr = length((w - vec2(${TERRACE_X.toFixed(2)}, ${TERRACE_Z.toFixed(2)})) / vec2(1.06, 0.94));
  float pierBreath =
    (exp(-pow((dP0 - 1.15) / 0.28, 2.0)) * sin(uTime * 1.35) +
     exp(-pow((dP1 - 1.15) / 0.28, 2.0)) * sin(uTime * 1.35 + 1.8)) * 0.015;
  float shoreLap =
    exp(-pow((dTerr - ${(TERRACE_OBSTACLE_R + 0.18).toFixed(2)}) / 0.28, 2.0)) *
    sin(uTime * 1.02 + atan(w.y - ${TERRACE_Z.toFixed(2)}, w.x - ${TERRACE_X.toFixed(2)}) * 2.0) * 0.011;
  hNext += (pierBreath + shoreLap) * uSimStep;

  // Slow periodic laminar tidal swash rolling gently past the coastal outcrop.
  float swashBand = exp(-pow((w.y + 6.5 - sin(uTime * 0.32) * 4.2) / 1.35, 2.0));
  hNext += swashBand * cos(uTime * 0.64 + w.x * 0.14) * 0.0055 * uSimStep;

  // Interactive visitor pointer / touch wake impulse (preserved at full tactile responsiveness).
  if (abs(uDrop.z) > 0.0005) {
    float r = length((vUv - uDrop.xy) * ${WATER_SIM_SIZE.toFixed(2)});
    hNext += exp(-r * r * 2.8) * uDrop.z;
  }

  // Lift-off radial pressure ring around the volcanic outcrop when Elias departs.
  if (abs(uPulse.z) > 0.0005) {
    float r = length((vUv - uPulse.xy) * ${WATER_SIM_SIZE.toFixed(2)});
    hNext += exp(-pow((r - 2.35) / 0.55, 2.0)) * uPulse.z;
  }

  vec2 edgeDist = min(vUv, 1.0 - vUv);
  float border = smoothstep(0.0, 0.08, min(edgeDist.x, edgeDist.y));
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
uniform float uPortalGain;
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

// Smooth multi-scale wind-gust envelope ("cat's-paws") traveling slowly across the tidal mirror.
float gustField(vec2 p, float t) {
  vec2 w1 = p * 0.062 - vec2(t * 0.03, t * 0.016);
  vec2 w2 = mat2(0.82, 0.57, -0.57, 0.82) * p * 0.135 - vec2(t * 0.05, -t * 0.02);
  float g = noise2(w1) * 0.65 + noise2(w2) * 0.35;
  return smoothstep(0.36, 0.76, g);
}

// Fine anisotropic capillary ripples driven locally by wind gusts.
vec2 capillarySlope(vec2 p, float t, float distFade) {
  vec2 q1 = p * vec2(1.4, 2.35) - vec2(t * 0.22, t * 0.36);
  vec2 q2 = mat2(0.76, 0.65, -0.65, 0.76) * p * vec2(2.9, 4.5) - vec2(-t * 0.28, t * 0.44);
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
    simSlope = vec2(hR - hL, hU - hD) * 9.2 * boxFade;
    simOpen = c0.b;
  }

  // 2. Traveling wind cat's-paws over obsidian tidal glass.
  float t = uReduced > 0.5 ? 1.8 : uTime;
  float gust = gustField(p, t);
  float capFade = 1.0 - smoothstep(14.0, 68.0, dist);
  vec2 cap = capillarySlope(p, t, capFade) * (0.018 + 0.064 * gust);

  float slowSwell = cos(p.y * 0.22 - t * 0.38 + p.x * 0.08) * 0.01 * (1.0 - smoothstep(26.0, 95.0, dist));
  vec2 totalSlope = simSlope + cap + vec2(0.0, slowSwell);
  vec3 normal = normalize(vec3(-totalSlope.x, 1.0, -totalSlope.y));

  float distRough = smoothstep(18.0, 98.0, dist) * 0.22;
  float roughness = clamp(0.032 + 0.15 * gust + length(simSlope) * 0.28 + distRough, 0.028, 0.35);

  // 3. Planar reflection with 7-tap roughness-driven vertical anisotropic blur.
  vec2 mirrorUv = vProj.xy / max(vProj.w, 0.0001);
  vec2 distort = vec2(-totalSlope.x * 0.28, -totalSlope.y * 0.62) / (1.0 + dist * 0.015);
  distort *= 0.065 / (0.065 + length(distort));
  vec2 baseUv = clamp(mirrorUv + distort, vec2(0.003), vec2(0.997));

  float blurY = (0.0022 + roughness * 0.03) / (1.0 + dist * 0.011);
  float blurX = blurY * 0.24;
  vec3 refl = texture2D(tDiffuse, baseUv).rgb * 0.26;
  refl += texture2D(tDiffuse, clamp(baseUv + vec2(blurX, blurY), vec2(0.003), vec2(0.997))).rgb * 0.19;
  refl += texture2D(tDiffuse, clamp(baseUv - vec2(blurX, blurY), vec2(0.003), vec2(0.997))).rgb * 0.19;
  refl += texture2D(tDiffuse, clamp(baseUv + vec2(-blurX, blurY * 2.1), vec2(0.003), vec2(0.997))).rgb * 0.12;
  refl += texture2D(tDiffuse, clamp(baseUv + vec2(blurX, -blurY * 2.1), vec2(0.003), vec2(0.997))).rgb * 0.12;
  refl += texture2D(tDiffuse, clamp(baseUv + vec2(0.0, blurY * 3.4), vec2(0.003), vec2(0.997))).rgb * 0.06;
  refl += texture2D(tDiffuse, clamp(baseUv - vec2(0.0, blurY * 3.4), vec2(0.003), vec2(0.997))).rgb * 0.06;

  // 4. Physical Schlick Fresnel over submerged dark volcanic basalt bed.
  float ndotv = clamp(dot(normal, viewDir), 0.02, 1.0);
  float fresnel = 0.04 + 0.96 * pow(1.0 - ndotv, 4.2) / (1.0 + 1.8 * roughness * roughness);
  float fr = mix(0.24, 0.95, fresnel);

  float bedGrain = noise2(p * 3.4) * 0.55 + noise2(p * 11.2) * 0.45;
  vec3 deepBed = vec3(0.01, 0.016, 0.024) * (0.72 + 0.56 * bedGrain);
  vec3 col = mix(deepBed, refl, fr);

  // 5. Specular warm alabaster shimmer along wave crests & interactive pointer ripples.
  vec3 portalPos = vec3(${PORTAL_X.toFixed(2)}, ${PORTAL_LIGHT_Y.toFixed(2)}, ${PORTAL_Z.toFixed(2)});
  vec3 toPortal = portalPos - vWorld;
  float rDist = length(toPortal);
  vec3 lDir = toPortal / max(rDist, 0.01);
  vec3 halfV = normalize(lDir + viewDir);
  float specExp = mix(220.0, 28.0, roughness * 2.4);
  float portalSpec = pow(max(dot(normal, halfV), 0.0), specExp) * (0.4 + 0.6 * gust + length(simSlope) * 1.4);
  float rAtten = 1.0 / (1.0 + rDist * rDist * 0.0036);
  vec3 portalTint = mix(vec3(1.0, 0.78, 0.54), vec3(0.58, 0.84, 1.08), uChurch);
  col += portalTint * portalSpec * rAtten * 1.25 * uPortalGain;

  // Subtle cool pre-dawn sky glint catching the interactive wave crests in the foreground.
  vec3 skyHalf = normalize(normalize(vec3(-0.1, 0.42, -0.9)) + viewDir);
  float wakeGlint = pow(max(dot(normal, skyHalf), 0.0), 44.0) * smoothstep(0.02, 0.25, length(simSlope));
  col += vec3(0.32, 0.42, 0.54) * wakeGlint * 0.85;

  // 6. Delicate meniscus contact rim around the volcanic outcrop & massive concrete piers.
  vec2 dT = (p - vec2(${TERRACE_X.toFixed(2)}, ${TERRACE_Z.toFixed(2)})) / vec2(1.06, 0.94);
  float shoreD = length(dT) - ${TERRACE_OBSTACLE_R.toFixed(2)};
  float shoreRim = exp(-abs(shoreD) * 7.0) * smoothstep(-0.25, 0.1, shoreD);
  vec2 b0 = abs(p - vec2(${PORTAL_PIERS[0][0].toFixed(2)}, ${PORTAL_PIERS[0][1].toFixed(2)})) - vec2(0.75, 1.02);
  float p0D = length(max(b0, 0.0)) + min(max(b0.x, b0.y), 0.0);
  vec2 b1 = abs(p - vec2(${PORTAL_PIERS[1][0].toFixed(2)}, ${PORTAL_PIERS[1][1].toFixed(2)})) - vec2(0.75, 1.02);
  float p1D = length(max(b1, 0.0)) + min(max(b1.x, b1.y), 0.0);
  float pierRim = exp(-abs(p0D) * 6.5) + exp(-abs(p1D) * 6.5);
  float waveContact = clamp(length(simSlope) * 2.2, 0.0, 1.0);
  col += vec3(0.28, 0.35, 0.44) * shoreRim * (0.14 + 0.24 * waveContact);
  col += portalTint * pierRim * (0.16 + 0.26 * waveContact) * uPortalGain;
  // Physical contact AO darkening right where massive rock and concrete enter the water.
  col *= 0.64 + 0.36 * simOpen;

  // 7. Gentle highlight control in the lowest foreground water band so typography stays crisp.
  vec2 ndc = vClip.xy / max(vClip.w, 0.0001);
  float copyZone = 1.0 - smoothstep(-0.82, -0.26, ndc.y);
  col *= 1.0 - copyZone * 0.44;

  // 8. Seamless atmospheric horizon melt into pre-dawn coastal mist.
  float fog = dist * uFogDensity * 1.12;
  float fogAmt = 1.0 - exp(-fog * fog);
  float horizonBlend = smoothstep(52.0, 185.0, dist);
  col = mix(col, uFogColor, max(fogAmt, horizonBlend));

  gl_FragColor = vec4(col, 1.0);
}`;

export interface TidalMirrorWater {
  group: THREE.Group;
  disturb(worldX: number, worldZ: number, strength: number): void;
  triggerLiftPulse(): void;
  update(opts: {
    renderer: THREE.WebGLRenderer;
    camera: THREE.Camera;
    time: number;
    dt: number;
    church: number;
    portalGain: number;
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

  // High-definition real-time GPU 2D shallow-water simulation (256x256 desktop, 160x160 mobile).
  const simSize = mobile ? 160 : 256;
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

  const initScene = new THREE.Scene();
  const simCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const initMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.5, 1.0) });
  initScene.add(new THREE.Mesh(quadGeo, initMat));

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

  const waterUniforms = {
    textureMatrix: { value: null },
    tDiffuse: { value: null },
    color: { value: null },
    uWaveSim: { value: rtA.texture },
    uWaveTexel: { value: new THREE.Vector2(1 / simSize, 1 / simSize) },
    uTime: { value: 0 },
    uChurch: { value: 0 },
    uPortalGain: { value: 1 },
    uReduced: { value: reduced ? 1 : 0 },
    uFogColor: { value: new THREE.Color(0x283340) },
    uFogDensity: { value: 0.0105 },
  };

  const planeGeo = new THREE.PlaneGeometry(420, 420, 1, 1);
  const mirror = new Reflector(planeGeo, {
    textureWidth: mobile ? 420 : 960,
    textureHeight: mobile ? 500 : 600,
    multisample: 0,
    shader: {
      name: 'NeonTidalMirrorR2',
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
      pendingDropAmt = THREE.MathUtils.clamp(strength, -0.38, 0.38);
    },
    triggerLiftPulse() {
      if (reduced) return;
      pulseEnergy = 0.36;
    },
    update({ renderer: gl, camera, time, dt, church, portalGain, fogColor, fogDensity }) {
      mirror.position.set(camera.position.x, 0, camera.position.z - 40);

      if (!reduced) {
        const terraceUv = worldToSimUv(TERRACE_X, TERRACE_Z) ?? [0.5, 0.5];
        simUniforms.uPrev.value = rtA.texture;
        simUniforms.uTime.value = time;
        simUniforms.uSimStep.value = THREE.MathUtils.clamp(dt * 48, 0.3, 0.92);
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

        const tmp = rtA;
        rtA = rtB;
        rtB = tmp;
      }

      const u = mirrorMat.uniforms;
      if (u['uWaveSim']) u['uWaveSim'].value = rtA.texture;
      if (u['uTime']) u['uTime'].value = time;
      if (u['uChurch']) u['uChurch'].value = church;
      if (u['uPortalGain']) u['uPortalGain'].value = portalGain;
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
