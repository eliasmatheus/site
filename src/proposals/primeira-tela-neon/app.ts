/**
 * Main WebGL orchestrator for Neon Lab R2 ("A Mare da Alvorada").
 * Coordinates:
 *  - Lazy-loaded original PBR WebP textures (basalt, coastal cliff, board-formed concrete, sky)
 *  - Photographic pre-dawn silver-slate coastal sky + J2000 stars (strictly no eclipse)
 *  - High-density triplanar volcanic basalt outcrop & fractured coastal sea-cliffs
 *  - Monumental board-formed concrete architectural portal with recessed warm alabaster light-slit
 *  - Drifting sea-fog banks, atmospheric mist motes, and distant coastal birds
 *  - 256x256 GPU 2D shallow-water ripple simulation & interactive pointer wake
 *  - Grounded astronaut with dark reflective mirror visor (ZERO face) and real soft shadow
 *  - Smooth passage straight through the concrete portal into the church (Stop 01, no bell tower)
 */
import * as THREE from 'three';
import type { NeonAppHandle } from './boot';
import { createCoastalAtmosphere } from './atmosphere';
import { createGroundedAstronaut } from './astronaut';
import { createChurchThreshold } from './church';
import {
  CHURCH_X,
  CHURCH_Z1,
  PORTAL_LIGHT_Y,
  PORTAL_X,
  PORTAL_Z,
  TERRACE_X,
  TERRACE_Y,
  TERRACE_Z,
} from './constants';
import { createArchitecturalPortal } from './portal';
import { createNeonPost } from './post';
import { createTwilightSky } from './sky';
import { createNeonSound } from './sound';
import { createCoastalTerrain } from './terrace';
import { loadNeonTextures } from './textures';
import { createTidalMirrorWater } from './water';

export type NeonViewMode = 'default' | 'macro' | 'rock' | 'cliff' | 'portal';

export interface NeonAppOptions {
  root: HTMLElement;
  reduced: boolean;
  shot: number | null;
  macro: boolean;
  record: boolean;
}

export interface NeonDebugApi {
  setProgress(s: number): void;
  setMacro(enabled: boolean): void;
  setViewMode(mode: NeonViewMode): void;
  disturbWater(wx: number, wz: number, strength?: number): void;
  getMetrics(): {
    frames: number;
    avgFrameMs: number;
    p95FrameMs: number;
    minFrameMs: number;
    maxFrameMs: number;
    dpr: number;
    width: number;
    height: number;
    drawCalls: number;
    triangles: number;
  };
  resetMetrics(): void;
}

declare global {
  interface Window {
    __neonDebug?: NeonDebugApi;
  }
}

const smooth = (a: number, b: number, x: number): number => THREE.MathUtils.smoothstep(x, a, b);

export async function createNeonApp(opts: NeonAppOptions): Promise<NeonAppHandle> {
  const { root, reduced, shot, record } = opts;
  let viewMode: NeonViewMode = opts.macro ? 'macro' : 'default';

  const canvas = root.querySelector<HTMLCanvasElement>('[data-gl]');
  if (!canvas) throw new Error('Missing WebGL canvas');

  const mobile = matchMedia(
    '(max-width: 767px), (pointer: coarse) and (max-width: 1024px)',
  ).matches;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
    stencil: false,
    preserveDrawingBuffer: shot !== null || record || viewMode !== 'default',
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

  let dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.75 : 1.5);
  renderer.setPixelRatio(dpr);

  // Load original compressed PBR textures + pre-dawn sky plate strictly after first visitor sign.
  const textures = await loadNeonTextures(renderer);

  const scene = new THREE.Scene();
  const fogColor = new THREE.Color(0x283340);
  const fog = new THREE.FogExp2(fogColor.getHex(), 0.0105);
  scene.fog = fog;

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 1400);
  scene.add(camera);

  // Pre-dawn coastal lighting rig:
  // 1) Warm pale alabaster key light from the concrete portal casting a tight 6.4 m PCFSoft shadow
  //    of Elias and the weathered basalt boulders across the wet coastal outcrop.
  const portalKey = new THREE.DirectionalLight(0xf6cba0, 2.55);
  portalKey.position.set(PORTAL_X, PORTAL_LIGHT_Y + 3.2, PORTAL_Z + 1.5);
  portalKey.target.position.set(TERRACE_X, TERRACE_Y, TERRACE_Z);
  portalKey.castShadow = true;
  portalKey.shadow.mapSize.set(mobile ? 768 : 1024, mobile ? 768 : 1024);
  portalKey.shadow.camera.near = 6;
  portalKey.shadow.camera.far = 28;
  portalKey.shadow.camera.left = -3.4;
  portalKey.shadow.camera.right = 3.4;
  portalKey.shadow.camera.top = 3.4;
  portalKey.shadow.camera.bottom = -2.4;
  portalKey.shadow.bias = -0.0005;
  portalKey.shadow.normalBias = 0.025;
  scene.add(portalKey, portalKey.target);

  // 2) Cool silver-blue pre-dawn overcast sky fill + raking front-side light revealing board-formed
  //    concrete seams & volcanic rock strata cleanly even in wide shots.
  const skyHemi = new THREE.HemisphereLight(0xaac6e0, 0x26303d, 1.2);
  const rakeSky = new THREE.DirectionalLight(0xb8d0e8, 1.55);
  rakeSky.position.set(9.5, 11.5, 12.5);
  rakeSky.target.position.set(PORTAL_X * 0.4, 2.2, PORTAL_Z * 0.6);
  scene.add(skyHemi, rakeSky, rakeSky.target);

  // 3) Localized warm alabaster spill illuminating the inner concrete reveals & nearby water.
  const portalPoint = new THREE.PointLight(0xffcf9b, 26, 26, 1.7);
  portalPoint.position.set(PORTAL_X, PORTAL_LIGHT_Y, PORTAL_Z + 1.8);
  scene.add(portalPoint);

  // World modules.
  const sky = createTwilightSky(textures.sky, dpr);
  const terrain = createCoastalTerrain(textures.basalt, textures.cliff, mobile);
  const portal = createArchitecturalPortal(textures.concrete);
  const atmosphere = createCoastalAtmosphere(mobile, reduced, dpr);
  const water = createTidalMirrorWater(renderer, mobile, reduced);
  const church = createChurchThreshold();
  const astronaut = createGroundedAstronaut(renderer, textures.sky);
  const post = createNeonPost(renderer, mobile);
  const sound = createNeonSound();

  scene.add(
    sky.group,
    terrain.group,
    portal.group,
    atmosphere.group,
    water.group,
    church.group,
    astronaut.root,
    astronaut.contactGroup,
  );

  // Contemplative three-quarter profile stance looking across the dark tidal mirror toward the
  // concrete portal (breaks completely away from the frontal "character select" look).
  astronaut.root.position.set(TERRACE_X, TERRACE_Y, TERRACE_Z);
  const STAND_YAW = -2.02;
  astronaut.root.rotation.set(0, STAND_YAW, 0);

  await astronaut.ready;

  const resize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    post.setSize(w, h, dpr);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);

  let targetS = shot !== null ? THREE.MathUtils.clamp(shot, 0, 1) : 0;
  let currentS = targetS;
  let lastS = currentS;
  let liftPulseFired = currentS > 0.36;

  const addScrollDelta = (delta: number): void => {
    if (shot !== null) return;
    targetS = THREE.MathUtils.clamp(targetS + delta, 0, 1);
  };

  window.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      addScrollDelta(e.deltaY * 0.00042);
    },
    { passive: false },
  );

  let touchY = 0;
  let touchActive = false;
  const raycaster = new THREE.Raycaster();
  const waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPoint = new THREE.Vector3();
  const ndcPtr = new THREE.Vector2();
  const pointerTarget = new THREE.Vector2();
  const pointerSmooth = new THREE.Vector2();
  let lastWakeX = 0;
  let lastWakeZ = 0;
  let hasLastWake = false;

  const injectPointerRipple = (clientX: number, clientY: number, gain: number): void => {
    if (reduced) return;
    ndcPtr.set((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndcPtr, camera);
    if (raycaster.ray.intersectPlane(waterPlane, hitPoint)) {
      if (hasLastWake) {
        const move = Math.hypot(hitPoint.x - lastWakeX, hitPoint.z - lastWakeZ);
        if (move < 0.07) return;
      }
      lastWakeX = hitPoint.x;
      lastWakeZ = hitPoint.z;
      hasLastWake = true;
      water.disturb(hitPoint.x, hitPoint.z, gain);
    }
  };

  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'mouse') {
        pointerTarget.set(
          (e.clientX / window.innerWidth) * 2 - 1,
          (e.clientY / window.innerHeight) * 2 - 1,
        );
        injectPointerRipple(e.clientX, e.clientY, 0.16);
      }
    },
    { passive: true },
  );

  window.addEventListener(
    'pointerdown',
    (e) => {
      if ((e.target as Element | null)?.closest('a, button, summary, details')) return;
      injectPointerRipple(e.clientX, e.clientY, 0.28);
    },
    { passive: true },
  );

  window.addEventListener(
    'touchstart',
    (e) => {
      const t = e.touches[0];
      if (!t) return;
      touchActive = true;
      touchY = t.clientY;
      injectPointerRipple(t.clientX, t.clientY, 0.24);
    },
    { passive: true },
  );

  window.addEventListener(
    'touchmove',
    (e) => {
      if (!touchActive) return;
      const t = e.touches[0];
      if (!t) return;
      const dy = touchY - t.clientY;
      touchY = t.clientY;
      addScrollDelta(dy * 0.0014);
      injectPointerRipple(t.clientX, t.clientY, 0.18);
    },
    { passive: true },
  );

  window.addEventListener(
    'touchend',
    () => {
      touchActive = false;
    },
    { passive: true },
  );

  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') addScrollDelta(0.08);
    else if (e.key === 'ArrowUp' || e.key === 'PageUp') addScrollDelta(-0.08);
    else if (e.key === 'Home') targetS = 0;
    else if (e.key === 'End') targetS = 1;
  });

  const openingEl = root.querySelector<HTMLElement>('[data-opening]');
  const thresholdEl = root.querySelector<HTMLElement>('[data-threshold]');
  const railEl = root.querySelector<HTMLElement>('[data-rail]');
  const railFillEl = root.querySelector<HTMLElement>('[data-rail-fill]');

  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  const tmpPos = new THREE.Vector3();
  const tmpLook = new THREE.Vector3();
  const astroPos = new THREE.Vector3();
  const openFog = new THREE.Color(0x242e3b);
  const churchFog = new THREE.Color(0x161f2a);
  const warmKeyCol = new THREE.Color(0xf6cba0);
  const coolKeyCol = new THREE.Color(0xa6cbe8);

  const frameTimes: number[] = [];
  const MAX_SAMPLES = 360;
  let lastDrawCalls = 0;
  let lastTriangles = 0;

  let clock = 0;
  let lastNow = performance.now();
  let slowStreak = 0;
  let rafId = 0;

  if (!reduced) {
    for (let i = 0; i < 24; i++) {
      water.update({
        renderer,
        camera,
        time: i * 0.04,
        dt: 0.016,
        church: 0,
        portalGain: 1,
        fogColor,
        fogDensity: fog.density,
      });
    }
  }

  const renderFrame = (): void => {
    rafId = requestAnimationFrame(renderFrame);
    const frameStart = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (frameStart - lastNow) / 1000));
    lastNow = frameStart;
    if (!reduced) clock += dt;

    const ease = reduced || shot !== null ? 1 : 1 - Math.exp(-dt * 5.2);
    currentS += (targetS - currentS) * ease;
    const speed = (currentS - lastS) / dt;
    lastS = currentS;

    if (currentS > 0.35 && !liftPulseFired) {
      liftPulseFired = true;
      water.triggerLiftPulse();
    } else if (currentS < 0.22) {
      liftPulseFired = false;
    }

    const meetT = smooth(0.04, 0.24, currentS);
    const turnT = smooth(0.24, 0.42, currentS);
    const flyT = smooth(0.35, 0.54, currentS);
    const churchT = smooth(0.56, 0.94, currentS);
    const crossingVeil = smooth(0.48, 0.66, currentS) * (1 - smooth(0.66, 0.82, currentS));

    const flightX = THREE.MathUtils.lerp(
      TERRACE_X,
      THREE.MathUtils.lerp(PORTAL_X, CHURCH_X, smooth(0.62, 1.0, currentS)),
      smooth(0.35, 0.72, currentS),
    );
    const flightY =
      TERRACE_Y +
      smooth(0.35, 0.64, currentS) * 2.5 +
      smooth(0.64, 1.0, currentS) * 0.8 +
      (reduced ? 0 : Math.sin(clock * 1.1) * 0.05 * flyT);
    const flightZ = THREE.MathUtils.lerp(
      TERRACE_Z,
      THREE.MathUtils.lerp(PORTAL_Z, CHURCH_Z1 + 8.5, smooth(0.62, 1.0, currentS)),
      smooth(0.35, 0.72, currentS),
    );
    astroPos.set(flightX, flightY, flightZ);
    astronaut.root.position.copy(astroPos);

    // Smooth turn from contemplative 3/4 side-rear gaze straight down the portal axis.
    const targetYaw = THREE.MathUtils.lerp(STAND_YAW, -Math.PI + 0.22, turnT);
    astronaut.root.rotation.set(-0.22 * flyT, targetYaw, 0);

    astronaut.update({
      dt,
      time: clock,
      fly: flyT,
      reduced,
      lamp: smooth(0.56, 0.82, currentS),
      standingX: TERRACE_X,
      standingZ: TERRACE_Z,
    });

    const tall = camera.aspect < 1;
    if (!reduced) {
      pointerSmooth.lerp(pointerTarget, 1 - Math.exp(-dt * 3.0));
    }

    if (viewMode === 'macro') {
      // Close-up of boots + weathered volcanic rock contact & shadow.
      camPos.set(TERRACE_X - 1.12, TERRACE_Y + 0.36, TERRACE_Z + 1.05);
      camLook.set(TERRACE_X + 0.02, TERRACE_Y + 0.14, TERRACE_Z - 0.02);
      camera.fov = 26;
    } else if (viewMode === 'rock') {
      // Close-up inspection of weathered basalt outcrop texture, puddles & shoreline boulders.
      camPos.set(TERRACE_X - 1.8, TERRACE_Y + 0.95, TERRACE_Z + 1.75);
      camLook.set(TERRACE_X - 0.15, TERRACE_Y + 0.05, TERRACE_Z - 0.15);
      camera.fov = 28;
    } else if (viewMode === 'cliff') {
      // Close-up inspection of fractured coastal cliff triplanar PBR strata & mist.
      camPos.set(-7.5, 2.2, -11.0);
      camLook.set(-16.5, 2.4, -22.5);
      camera.fov = 30;
    } else if (viewMode === 'portal') {
      // Close-up inspection of board-formed cast concrete portal piers & waterline contact.
      camPos.set(PORTAL_X + 2.8, 1.9, PORTAL_Z + 7.2);
      camLook.set(PORTAL_X - 1.8, 2.2, PORTAL_Z);
      camera.fov = 32;
    } else {
      // Keyframe 0: Opening artwork composed so:
      //  - The ENTIRE monumental board-formed concrete lintel sits cleanly inside both desktop
      //    (1440x900) and mobile (390x844) frames with pre-dawn cloud sky breathing above it!
      //  - Elias's full silhouette & volcanic outcrop sit comfortably inside frame with clean margins.
      //  - The ENTIRE lower 28% stays uninterrupted dark reflective water behind BOTH copy columns!
      const p0x = tall ? 1.05 : 0.48;
      const p0y = tall ? 1.88 : 1.76;
      const p0z = tall ? 9.65 : 5.95;
      const l0x = tall ? 0.12 : -0.32;
      const l0y = tall ? 1.05 : 1.48;
      const l0z = tall ? -9.5 : -10.5;

      // Keyframe 1: Intimate glide past Elias's dark reflective mirror visor (ZERO face shown).
      const p1x = tall ? TERRACE_X - 1.45 : TERRACE_X - 1.58;
      const p1y = tall ? TERRACE_Y + 1.56 : TERRACE_Y + 1.52;
      const p1z = tall ? TERRACE_Z + 2.05 : TERRACE_Z + 1.75;
      const l1x = TERRACE_X - 0.1;
      const l1y = TERRACE_Y + 1.48;
      const l1z = TERRACE_Z - 0.8;

      // Keyframe 2: Over-the-shoulder flight piercing straight through the monumental concrete portal.
      const p2x = astroPos.x + (tall ? 0.95 : 1.35);
      const p2y = astroPos.y + 1.52;
      const p2z = astroPos.z + (tall ? 4.4 : 3.7);
      const l2x = THREE.MathUtils.lerp(PORTAL_X, CHURCH_X, smooth(0.55, 0.95, currentS));
      const l2y = THREE.MathUtils.lerp(PORTAL_LIGHT_Y, 4.6, smooth(0.55, 0.95, currentS));
      const l2z = THREE.MathUtils.lerp(PORTAL_Z - 6, CHURCH_Z1 - 14, smooth(0.55, 0.95, currentS));

      camPos.set(p0x, p0y, p0z);
      camLook.set(l0x, l0y, l0z);

      const meetWeight = meetT * (1 - smooth(0.32, 0.52, currentS));
      camPos.lerp(tmpPos.set(p1x, p1y, p1z), meetWeight);
      camLook.lerp(tmpLook.set(l1x, l1y, l1z), meetWeight);

      const chaseT = smooth(0.32, 0.58, currentS);
      camPos.lerp(tmpPos.set(p2x, p2y, p2z), chaseT);
      camLook.lerp(tmpLook.set(l2x, l2y, l2z), chaseT);

      if (!reduced) {
        const breathAmt = 1 - 0.55 * chaseT;
        camPos.x += (Math.sin(clock * 0.26) * 0.045 + pointerSmooth.x * 0.26) * breathAmt;
        camPos.y += (Math.sin(clock * 0.2 + 1.1) * 0.032 - pointerSmooth.y * 0.12) * breathAmt;
      }

      const baseFov = tall ? 56 : 36;
      const chaseFov = tall ? 60 : 44;
      camera.fov = THREE.MathUtils.lerp(baseFov, chaseFov, chaseT);
    }

    camera.position.copy(camPos);
    camera.lookAt(camLook);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    fogColor.copy(openFog).lerp(churchFog, churchT);
    fog.color.copy(fogColor);
    fog.density = THREE.MathUtils.lerp(0.0108, 0.0142, churchT);

    const portalGain = 1 - smooth(0.76, 0.95, currentS);
    portalKey.color.copy(warmKeyCol).lerp(coolKeyCol, churchT);
    portalKey.intensity = THREE.MathUtils.lerp(2.55, 1.75, churchT);
    portalPoint.intensity = 26 * portalGain;

    sky.update({
      camera,
      time: clock,
      church: churchT,
      fogColor,
      portalCenter: portal.center,
    });
    terrain.update(clock, portalGain);
    portal.update({
      time: clock,
      cool: smooth(0.56, 0.78, currentS),
      crossing: crossingVeil,
      gain: portalGain,
    });
    atmosphere.update({
      time: clock,
      church: churchT,
      fogColor,
    });
    church.update(smooth(0.54, 0.96, currentS));
    water.update({
      renderer,
      camera,
      time: clock,
      dt,
      church: churchT,
      portalGain,
      fogColor,
      fogDensity: fog.density,
    });

    const sceneRenderCalls = post.render({
      scene,
      camera,
      time: clock,
      exposure: THREE.MathUtils.lerp(1.12, 1.16, churchT),
      bloom: 0.36 + crossingVeil * 0.2,
      grain: reduced ? 0 : 0.24,
    });

    if (openingEl) {
      const openVis = viewMode !== 'default' ? 0 : 1 - smooth(0.03, 0.14, currentS);
      openingEl.style.opacity = openVis.toFixed(3);
      openingEl.style.transform = `translateY(${((1 - openVis) * 18).toFixed(1)}px)`;
    }
    if (thresholdEl) {
      const thVis = viewMode !== 'default' ? 0 : smooth(0.76, 0.92, currentS);
      thresholdEl.style.opacity = thVis.toFixed(3);
      thresholdEl.style.transform = `translateY(${((1 - thVis) * 14).toFixed(1)}px)`;
      thresholdEl.setAttribute('aria-hidden', thVis < 0.2 ? 'true' : 'false');
    }
    if (railEl && railFillEl) {
      railEl.classList.toggle('on', viewMode === 'default' && currentS > 0.015);
      railFillEl.style.transform = `scaleY(${currentS.toFixed(4)})`;
    }

    sound.update(speed, currentS);

    const frameMs = performance.now() - frameStart;
    frameTimes.push(frameMs);
    if (frameTimes.length > MAX_SAMPLES) frameTimes.shift();
    lastDrawCalls = sceneRenderCalls.calls;
    lastTriangles = sceneRenderCalls.triangles;

    if (dt > 0.028 && shot === null && !record) slowStreak++;
    else slowStreak = Math.max(0, slowStreak - 1);
    if (slowStreak > 50 && dpr > 0.85) {
      dpr = Math.max(0.85, dpr - 0.15);
      slowStreak = 0;
      resize();
    }
  };

  renderFrame();

  window.__neonDebug = {
    setProgress(s: number) {
      targetS = THREE.MathUtils.clamp(s, 0, 1);
      currentS = targetS;
    },
    setMacro(enabled: boolean) {
      viewMode = enabled ? 'macro' : 'default';
    },
    setViewMode(mode: NeonViewMode) {
      viewMode = mode;
    },
    disturbWater(wx: number, wz: number, strength = 0.26) {
      water.disturb(wx, wz, strength);
    },
    resetMetrics() {
      frameTimes.length = 0;
    },
    getMetrics() {
      const sorted = [...frameTimes].sort((a, b) => a - b);
      const count = sorted.length;
      const sum = sorted.reduce((acc, v) => acc + v, 0);
      const p95Idx = Math.min(count - 1, Math.floor(count * 0.95));
      return {
        frames: count,
        avgFrameMs: count ? Number((sum / count).toFixed(2)) : 0,
        p95FrameMs: count ? Number((sorted[p95Idx] ?? 0).toFixed(2)) : 0,
        minFrameMs: count ? Number((sorted[0] ?? 0).toFixed(2)) : 0,
        maxFrameMs: count ? Number((sorted[count - 1] ?? 0).toFixed(2)) : 0,
        dpr,
        width: window.innerWidth,
        height: window.innerHeight,
        drawCalls: lastDrawCalls,
        triangles: lastTriangles,
      };
    },
  };

  window.addEventListener('pagehide', () => {
    cancelAnimationFrame(rafId);
    sky.dispose();
    terrain.dispose();
    portal.dispose();
    atmosphere.dispose();
    water.dispose();
    church.dispose();
    astronaut.dispose();
    post.dispose();
    sound.dispose();
    textures.dispose();
    renderer.dispose();
  });

  return {
    setSound(on: boolean) {
      sound.setOn(on);
    },
    get soundOn() {
      return sound.on;
    },
    setProgress(s: number) {
      targetS = THREE.MathUtils.clamp(s, 0, 1);
    },
  };
}
