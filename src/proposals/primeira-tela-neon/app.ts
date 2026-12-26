/**
 * Main WebGL orchestrator for the Neon Lab first-screen proposal (/proposals/primeira-tela-neon/).
 * Coordinates:
 *  - Procedural blue-hour twilight sky + J2000 stars (no eclipse on frame 0)
 *  - Sculpted columnar volcanic basalt terrace + monumental coastal headlands
 *  - Real 3D luminous architectural ring with volumetric Tyndall mist
 *  - Real-time GPU 2D shallow-water wave simulation + anisotropic wind cat's-paws tidal mirror
 *  - Grounded astronaut with exact skinned-boot seating, soft cast shadow & visor face
 *  - Smooth scroll passage from stillness -> visor meeting -> lift-off & water shockwave
 *    -> crossing the ring -> concrete structural church threshold (Stop 01, no bell tower)
 */
import * as THREE from 'three';
import type { NeonAppHandle } from './boot';
import { createGroundedAstronaut } from './astronaut';
import { createChurchThreshold } from './church';
import {
  CHURCH_X,
  CHURCH_Z1,
  RING_X,
  RING_Y,
  RING_Z,
  TERRACE_X,
  TERRACE_Y,
  TERRACE_Z,
} from './constants';
import { createNeonPost } from './post';
import { createArchitecturalRing } from './ring';
import { createTwilightSky } from './sky';
import { createNeonSound } from './sound';
import { createBasaltTerrace } from './terrace';
import { createTidalMirrorWater } from './water';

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
  let macroMode = opts.macro;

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
    preserveDrawingBuffer: shot !== null || record || macroMode,
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping; // Handled in custom ACES post composite.
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

  let dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.75 : 1.5);
  renderer.setPixelRatio(dpr);

  const scene = new THREE.Scene();
  const fogColor = new THREE.Color(0x101721);
  const fog = new THREE.FogExp2(fogColor.getHex(), 0.0115);
  scene.fog = fog;

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 1400);
  scene.add(camera);

  // Sculptural lighting rig:
  // 1) Ring key directional light with a tight 6.4 m shadow frustum locked onto the basalt terrace
  //    so Elias's grounded boots cast a crisp, physically accurate shadow across the wet stone.
  const ringKey = new THREE.DirectionalLight(0xff9b5c, 3.2);
  ringKey.position.set(RING_X, RING_Y + 2.4, RING_Z);
  ringKey.target.position.set(TERRACE_X, TERRACE_Y, TERRACE_Z);
  ringKey.castShadow = true;
  ringKey.shadow.mapSize.set(mobile ? 768 : 1024, mobile ? 768 : 1024);
  ringKey.shadow.camera.near = 6;
  ringKey.shadow.camera.far = 26;
  ringKey.shadow.camera.left = -3.2;
  ringKey.shadow.camera.right = 3.2;
  ringKey.shadow.camera.top = 3.4;
  ringKey.shadow.camera.bottom = -2.2;
  ringKey.shadow.bias = -0.0005;
  ringKey.shadow.normalBias = 0.025;
  scene.add(ringKey, ringKey.target);

  // 2) Cool blue-hour zenith fill + subtle opposite sky rim so the suit reads with depth & volume.
  const skyHemi = new THREE.HemisphereLight(0x88b2db, 0x1e2530, 0.85);
  const coolFill = new THREE.DirectionalLight(0x8bb6e0, 1.05);
  coolFill.position.set(8.5, 9.0, 7.5);
  coolFill.target.position.set(TERRACE_X, TERRACE_Y + 0.8, TERRACE_Z);
  scene.add(skyHemi, coolFill, coolFill.target);

  // 3) Subtle warm point glow right near the basalt terrace to lift wet stone facets naturally.
  const ringGlowLight = new THREE.PointLight(0xff8442, 18, 22, 1.8);
  ringGlowLight.position.set(RING_X + 1.2, RING_Y - 0.8, RING_Z + 2.8);
  scene.add(ringGlowLight);

  // Build world modules.
  const sky = createTwilightSky(dpr);
  const terrace = createBasaltTerrace(mobile);
  const ring = createArchitecturalRing(mobile);
  const water = createTidalMirrorWater(renderer, mobile, reduced);
  const church = createChurchThreshold();
  const astronaut = createGroundedAstronaut(renderer);
  const post = createNeonPost(renderer, mobile);
  const sound = createNeonSound();

  scene.add(
    sky.group,
    terrace.group,
    ring.group,
    water.group,
    church.group,
    astronaut.root,
    astronaut.contactGroup,
  );

  // Place Elias firmly on the flat basalt terrace facing slightly toward the camera & ring.
  astronaut.root.position.set(TERRACE_X, TERRACE_Y, TERRACE_Z);
  const STAND_YAW = -0.62;
  astronaut.root.rotation.set(0, STAND_YAW, 0);

  await astronaut.ready;
  astronaut.setSeal(astronaut.hasFace ? 0.14 : 1);
  astronaut.setFaceLight(0.32);

  // Resize handling.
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

  // Smooth scroll progress (0 = opening stillness, 1 = arrival at church structural threshold).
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
        if (move < 0.08) return;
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
        injectPointerRipple(e.clientX, e.clientY, 0.14);
      }
    },
    { passive: true },
  );

  window.addEventListener(
    'pointerdown',
    (e) => {
      if ((e.target as Element | null)?.closest('a, button, summary, details')) return;
      injectPointerRipple(e.clientX, e.clientY, 0.24);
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
      injectPointerRipple(t.clientX, t.clientY, 0.2);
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
      injectPointerRipple(t.clientX, t.clientY, 0.16);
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
    if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') {
      addScrollDelta(0.08);
    } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
      addScrollDelta(-0.08);
    } else if (e.key === 'Home') {
      targetS = 0;
    } else if (e.key === 'End') {
      targetS = 1;
    }
  });

  // UI elements driven gently by scroll progress.
  const openingEl = root.querySelector<HTMLElement>('[data-opening]');
  const thresholdEl = root.querySelector<HTMLElement>('[data-threshold]');
  const railEl = root.querySelector<HTMLElement>('[data-rail]');
  const railFillEl = root.querySelector<HTMLElement>('[data-rail-fill]');

  // Pre-allocated camera & pose scratch vectors.
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  const tmpPos = new THREE.Vector3();
  const tmpLook = new THREE.Vector3();
  const astroPos = new THREE.Vector3();
  const openFog = new THREE.Color(0x161d28);
  const churchFog = new THREE.Color(0x141d27);
  const warmKeyCol = new THREE.Color(0xff9b5c);
  const coolKeyCol = new THREE.Color(0xa6cbe8);

  // Frame-cost telemetry ring buffer (for honest multi-run measurement in PROPOSTA.md).
  const frameTimes: number[] = [];
  const MAX_SAMPLES = 360;
  let lastDrawCalls = 0;
  let lastTriangles = 0;

  let clock = 0;
  let lastNow = performance.now();
  let slowStreak = 0;
  let rafId = 0;

  // Warm the GPU water simulation a few ticks on boot so the very first still already has gentle
  // physical ripples diffracting around the basalt terrace and ring piers.
  if (!reduced) {
    for (let i = 0; i < 24; i++) {
      water.update({
        renderer,
        camera,
        time: i * 0.04,
        dt: 0.016,
        church: 0,
        ringGain: 1,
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

    // Ease scroll smoothly (instant when reduced motion or fixed ?shot).
    const ease = reduced || shot !== null ? 1 : 1 - Math.exp(-dt * 5.2);
    currentS += (targetS - currentS) * ease;
    const speed = (currentS - lastS) / dt;
    lastS = currentS;

    // Trigger physical water shockwave around the basalt terrace right as Elias lifts off.
    if (currentS > 0.35 && !liftPulseFired) {
      liftPulseFired = true;
      water.triggerLiftPulse();
    } else if (currentS < 0.22) {
      liftPulseFired = false;
    }

    // Phases across the opening and passage toward Stop 01 (the church):
    // 0.00..0.14: Still opening frame
    // 0.14..0.34: Glide in toward Elias on the terrace, visor reveals his dimly lit face then seals
    // 0.34..0.64: Turn & lift-off from basalt terrace, crossing straight through the luminous ring
    // 0.64..1.00: Arrival in silver-slate mist before the church portal frames (no bell tower)
    const meetT = smooth(0.04, 0.24, currentS);
    const turnT = smooth(0.24, 0.42, currentS);
    const flyT = smooth(0.35, 0.54, currentS);
    const churchT = smooth(0.56, 0.94, currentS);
    const crossingVeil = smooth(0.48, 0.66, currentS) * (1 - smooth(0.66, 0.82, currentS));

    // Visor opens subtly as we meet him on the stone, seals cleanly before lift-off.
    const visorSeal = astronaut.hasFace
      ? THREE.MathUtils.clamp(0.14 + smooth(0.26, 0.38, currentS) * 0.86, 0, 1)
      : 1;
    astronaut.setSeal(visorSeal);
    astronaut.setFaceLight(0.32 + smooth(0.08, 0.22, currentS) * 0.38);

    // Astronaut trajectory: planted on basalt terrace -> poised turn -> glide through ring -> church.
    const flightX = THREE.MathUtils.lerp(
      TERRACE_X,
      THREE.MathUtils.lerp(RING_X, CHURCH_X, smooth(0.62, 1.0, currentS)),
      smooth(0.35, 0.72, currentS),
    );
    const flightY =
      TERRACE_Y +
      smooth(0.35, 0.64, currentS) * 2.45 +
      smooth(0.64, 1.0, currentS) * 0.75 +
      (reduced ? 0 : Math.sin(clock * 1.1) * 0.05 * flyT);
    const flightZ = THREE.MathUtils.lerp(
      TERRACE_Z,
      THREE.MathUtils.lerp(RING_Z, CHURCH_Z1 + 8.5, smooth(0.62, 1.0, currentS)),
      smooth(0.35, 0.72, currentS),
    );
    astroPos.set(flightX, flightY, flightZ);
    astronaut.root.position.copy(astroPos);

    // Orientation: 3/4 portrait stance -> turning away toward the ring -> slight forward flight lean.
    const targetYaw = THREE.MathUtils.lerp(STAND_YAW, Math.PI + 0.28, turnT);
    astronaut.root.rotation.set(-0.22 * flyT, targetYaw, 0);

    // Update astronaut animation, exact boot grounding, and contact-occlusion decals.
    astronaut.update({
      dt,
      time: clock,
      fly: flyT,
      reduced,
      lamp: smooth(0.56, 0.82, currentS),
      standingX: TERRACE_X,
      standingZ: TERRACE_Z,
    });

    // Camera choreography: custom-composed for wide (1440x900) and tall portrait (390x844).
    const tall = camera.aspect < 1;
    if (!reduced) {
      pointerSmooth.lerp(pointerTarget, 1 - Math.exp(-dt * 3.0));
    }

    if (macroMode) {
      // Dedicated close-up verification framing directly on both planted boots & wet basalt contact.
      camPos.set(TERRACE_X - 0.88, TERRACE_Y + 0.34, TERRACE_Z + 1.24);
      camLook.set(TERRACE_X + 0.02, TERRACE_Y + 0.14, TERRACE_Z - 0.04);
      camera.fov = 26;
    } else {
      // Keyframe 0: Opening artwork:
      // - Desktop: ring framed grandly left-of-center with breathing room above header, Elias
      //   grounded on the wet basalt terrace in the right third with BOTH boots clearly ABOVE
      //   the bottom-right copy band!
      // - Mobile (390x844): ENTIRE ring fits cleanly inside the portrait frame above the dark
      //   mirror, Elias grounded on the right terrace well above the lower-third stacked copy.
      const p0x = tall ? 0.52 : 0.42;
      const p0y = tall ? 1.82 : 1.72;
      const p0z = tall ? 10.6 : 6.95;
      const l0x = tall ? -0.42 : -0.44;
      const l0y = tall ? 1.32 : 1.56;
      const l0z = tall ? -8.5 : -7.2;

      // Keyframe 1: Intimate meeting near the basalt terrace (visor & grounded boots clear).
      const p1x = tall ? TERRACE_X - 0.32 : TERRACE_X - 0.65;
      const p1y = tall ? TERRACE_Y + 1.48 : TERRACE_Y + 1.44;
      const p1z = tall ? TERRACE_Z + 3.25 : TERRACE_Z + 2.55;
      const l1x = TERRACE_X - (tall ? 0.15 : 0.38);
      const l1y = TERRACE_Y + 1.38;
      const l1z = TERRACE_Z - 1.2;

      // Keyframe 2: Over-the-shoulder flight piercing cleanly through the luminous ring.
      const p2x = astroPos.x + (tall ? 0.95 : 1.35);
      const p2y = astroPos.y + 1.52;
      const p2z = astroPos.z + (tall ? 4.4 : 3.7);
      const l2x = THREE.MathUtils.lerp(RING_X, CHURCH_X, smooth(0.55, 0.95, currentS));
      const l2y = THREE.MathUtils.lerp(RING_Y, 4.6, smooth(0.55, 0.95, currentS));
      const l2z = THREE.MathUtils.lerp(RING_Z - 6, CHURCH_Z1 - 14, smooth(0.55, 0.95, currentS));

      camPos.set(p0x, p0y, p0z);
      camLook.set(l0x, l0y, l0z);

      const meetWeight = meetT * (1 - smooth(0.32, 0.52, currentS));
      camPos.lerp(tmpPos.set(p1x, p1y, p1z), meetWeight);
      camLook.lerp(tmpLook.set(l1x, l1y, l1z), meetWeight);

      const chaseT = smooth(0.32, 0.58, currentS);
      camPos.lerp(tmpPos.set(p2x, p2y, p2z), chaseT);
      camLook.lerp(tmpLook.set(l2x, l2y, l2z), chaseT);

      if (!reduced) {
        // Gentle optical breath + subtle mouse parallax (never nausea-inducing).
        const breathAmt = 1 - 0.55 * chaseT;
        camPos.x += (Math.sin(clock * 0.28) * 0.045 + pointerSmooth.x * 0.26) * breathAmt;
        camPos.y += (Math.sin(clock * 0.21 + 1.1) * 0.032 - pointerSmooth.y * 0.12) * breathAmt;
      }

      const baseFov = tall ? 60 : 35;
      const chaseFov = tall ? 62 : 44;
      camera.fov = THREE.MathUtils.lerp(baseFov, chaseFov, chaseT);
    }

    camera.position.copy(camPos);
    camera.lookAt(camLook);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    // Atmospheric mood & lighting shift from warm blue-hour twilight to architectural silver-slate.
    fogColor.copy(openFog).lerp(churchFog, churchT);
    fog.color.copy(fogColor);
    fog.density = THREE.MathUtils.lerp(0.0112, 0.0145, churchT);

    const ringGain = 1 - smooth(0.76, 0.95, currentS);
    ringKey.color.copy(warmKeyCol).lerp(coolKeyCol, churchT);
    ringKey.intensity = THREE.MathUtils.lerp(3.15, 1.85, churchT);
    ringGlowLight.intensity = 18 * ringGain;

    // Update world layers.
    sky.update({
      camera,
      time: clock,
      church: churchT,
      fogColor,
      ringCenter: ring.center,
    });
    terrace.update(clock, ringGain);
    ring.update({
      time: clock,
      silver: smooth(0.56, 0.78, currentS),
      crossing: crossingVeil,
      gain: ringGain,
    });
    church.update(smooth(0.54, 0.96, currentS));
    water.update({
      renderer,
      camera,
      time: clock,
      dt,
      church: churchT,
      ringGain,
      fogColor,
      fogDensity: fog.density,
    });

    // Render scene through custom ACES + quarter-res warm bloom + film grain post pass.
    const sceneRenderCalls = post.render({
      scene,
      camera,
      time: clock,
      exposure: THREE.MathUtils.lerp(1.06, 1.12, churchT),
      bloom: 0.44 + crossingVeil * 0.24,
      grain: reduced ? 0 : 0.24,
    });

    // Update subtle HTML overlay transitions.
    if (openingEl) {
      const openVis = 1 - smooth(0.03, 0.14, currentS);
      openingEl.style.opacity = openVis.toFixed(3);
      openingEl.style.transform = `translateY(${((1 - openVis) * 18).toFixed(1)}px)`;
    }
    if (thresholdEl) {
      const thVis = smooth(0.76, 0.92, currentS);
      thresholdEl.style.opacity = thVis.toFixed(3);
      thresholdEl.style.transform = `translateY(${((1 - thVis) * 14).toFixed(1)}px)`;
      thresholdEl.setAttribute('aria-hidden', thVis < 0.2 ? 'true' : 'false');
    }
    if (railEl && railFillEl) {
      railEl.classList.toggle('on', currentS > 0.015);
      railFillEl.style.transform = `scaleY(${currentS.toFixed(4)})`;
    }

    sound.update(speed, currentS);

    // Record frame CPU+JS+render submission time & dynamically trim DPR if sustained > 24 ms.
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

  // Expose clean diagnostic handle for automated frame-cost benchmarking and captures.
  window.__neonDebug = {
    setProgress(s: number) {
      targetS = THREE.MathUtils.clamp(s, 0, 1);
      currentS = targetS;
    },
    setMacro(enabled: boolean) {
      macroMode = enabled;
    },
    disturbWater(wx: number, wz: number, strength = 0.22) {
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
    terrace.dispose();
    ring.dispose();
    water.dispose();
    church.dispose();
    astronaut.dispose();
    post.dispose();
    sound.dispose();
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
