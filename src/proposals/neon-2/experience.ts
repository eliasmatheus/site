/**
 * Main controller for /proposals/neon-2/ ("Out of Gravity").
 * Drives continuous damped 3D flight via wheel, trackpad, keyboard, touch drag, and chapter
 * jumps (forward and reverse), synchronizes the minimal floating HUD, projects Stage 03
 * Rainforest metrics with mobile-safe anti-overlap, and operates the Inside/Outside Guts View.
 */
import * as THREE from 'three';
import { CHAPTERS, STAGE_THREE_PINS, chapterAt } from './chapters';
import { createFlightAudio } from './audio';
import { createAstronaut } from './astronaut';
import { createFlightWorld } from './world';
import { createPostPipeline } from './post';

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const smoothstep = (a: number, b: number, x: number): number => {
  const k = clamp01((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};

export function mountNeonProposal(root: HTMLElement): () => void {
  const canvas = root.querySelector<HTMLCanvasElement>('[data-gl]');
  if (!canvas) return () => undefined;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mobile = window.innerWidth < 768 || window.matchMedia('(pointer: coarse)').matches;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !mobile,
      powerPreference: 'high-performance',
    });
  } catch {
    root.dataset['fallback'] = 'true';
    return () => undefined;
  }

  const pixelRatio = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

  const camera = new THREE.PerspectiveCamera(
    mobile ? 56 : 46,
    window.innerWidth / Math.max(1, window.innerHeight),
    0.1,
    900,
  );

  const world = createFlightWorld(renderer, mobile);
  const post = createPostPipeline(renderer, world.scene, camera, mobile);
  const audio = createFlightAudio();

  // DOM HUD references
  const gate = root.querySelector<HTMLElement>('[data-gate]');
  const loadFill = root.querySelector<HTMLElement>('[data-load-fill]');
  const loadStatus = root.querySelector<HTMLElement>('[data-load-status]');
  const enterSoundBtn = root.querySelector<HTMLButtonElement>('[data-enter-sound]');
  const enterMutedBtn = root.querySelector<HTMLButtonElement>('[data-enter-muted]');
  const soundBtn = root.querySelector<HTMLButtonElement>('[data-sound-toggle]');
  const gutsBtn = root.querySelector<HTMLButtonElement>('[data-guts-toggle]');
  const replayBtn = root.querySelector<HTMLButtonElement>('[data-replay]');
  const counterEl = root.querySelector<HTMLElement>('[data-counter]');
  const railFill = root.querySelector<HTMLElement>('[data-rail-fill]');
  const railLabel = root.querySelector<HTMLElement>('[data-rail-label]');
  const chapterNumEl = root.querySelector<HTMLElement>('[data-chapter-num]');
  const chapterYearEl = root.querySelector<HTMLElement>('[data-chapter-year]');
  const chapterTitleEl = root.querySelector<HTMLElement>('[data-chapter-title]');
  const chapterBodyEl = root.querySelector<HTMLElement>('[data-chapter-body]');
  const chapterWhisperEl = root.querySelector<HTMLElement>('[data-chapter-whisper]');
  const scrollCue = root.querySelector<HTMLElement>('[data-scroll-cue]');
  const crackHint = root.querySelector<HTMLElement>('[data-crack-hint]');
  const chapterButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-jump]')];
  const pinEls = new Map<string, HTMLElement>();
  for (const el of root.querySelectorAll<HTMLElement>('[data-pin]')) {
    const id = el.dataset['pin'];
    if (id) pinEls.set(id, el);
  }

  const astronaut = createAstronaut((frac) => {
    if (loadFill) loadFill.style.transform = `scaleX(${Math.max(0.08, frac)})`;
    if (loadStatus) {
      loadStatus.textContent =
        frac >= 1 ? 'Ready to fly' : `Loading world ${Math.round(frac * 100)}%`;
    }
  });
  world.scene.add(astronaut.group);

  let entered = false;
  let targetT = 0;
  let currentT = 0;
  let velocity = 0;
  let lastChapterIdx = -1;
  let crossedCrack = false;

  // Inside / Outside (Guts View) state
  let gutsTarget = 0;
  let gutsValue = 0;
  let gutsRadius = 0;

  const pointerTarget = new THREE.Vector2(0, 0);
  const pointer = new THREE.Vector2(0, 0);
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  const astroPos = new THREE.Vector3();
  const astroTan = new THREE.Vector3();
  const gutsOrigin = new THREE.Vector3();
  const projVec = new THREE.Vector3();

  const updateSoundUi = (): void => {
    const on = audio.isEnabled();
    if (soundBtn) {
      soundBtn.dataset['active'] = on ? 'true' : 'false';
      soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      const label = soundBtn.querySelector<HTMLElement>('[data-sound-state]');
      if (label) label.textContent = on ? 'on' : 'off';
    }
  };

  const toggleGuts = (force?: boolean): void => {
    const next = force ?? gutsTarget < 0.5;
    gutsTarget = next ? 1 : 0;
    if (next) gutsRadius = 0.5;
    audio.triggerGutsPulse(next);
    if (gutsBtn) {
      gutsBtn.dataset['active'] = next ? 'true' : 'false';
      gutsBtn.setAttribute('aria-pressed', next ? 'true' : 'false');
    }
    root.dataset['guts'] = next ? 'on' : 'off';
  };

  const enterExperience = (withSound: boolean): void => {
    if (entered) return;
    entered = true;
    root.dataset['entered'] = 'true';
    gate?.setAttribute('aria-hidden', 'true');
    audio.start(withSound);
    updateSoundUi();
  };

  const stepBy = (delta: number): void => {
    if (!entered) return;
    targetT = clamp01(targetT + delta);
    if (reduced) currentT = targetT;
  };

  const jumpToChapter = (index: number): void => {
    const ch = CHAPTERS[Math.max(0, Math.min(CHAPTERS.length - 1, index))];
    if (!ch) return;
    if (!entered) enterExperience(false);
    targetT = ch.anchor;
    if (reduced) currentT = targetT;
  };

  // Input listeners
  const life = new AbortController();
  const { signal } = life;

  enterSoundBtn?.addEventListener('click', () => enterExperience(true), { signal });
  enterMutedBtn?.addEventListener('click', () => enterExperience(false), { signal });
  soundBtn?.addEventListener(
    'click',
    () => {
      audio.setEnabled(!audio.isEnabled());
      updateSoundUi();
    },
    { signal },
  );
  gutsBtn?.addEventListener('click', () => toggleGuts(), { signal });
  replayBtn?.addEventListener('click', () => jumpToChapter(0), { signal });

  for (const btn of chapterButtons) {
    btn.addEventListener(
      'click',
      () => {
        const idx = Number(btn.dataset['jump'] ?? 0);
        if (Number.isFinite(idx)) jumpToChapter(idx);
      },
      { signal },
    );
  }

  // Mouse wheel & trackpad: normalized smooth flight forward and reverse.
  window.addEventListener(
    'wheel',
    (e) => {
      if (!entered) return;
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? window.innerHeight : 1;
      const dy = Math.max(-220, Math.min(220, e.deltaY * unit));
      stepBy(dy * 0.000185);
    },
    { passive: false, signal },
  );

  // Keyboard navigation (arrows, page up/down, space, home/end, 1-4, G, M).
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (!entered) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          enterExperience(false);
        }
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey)) {
        e.preventDefault();
        stepBy(e.key === 'PageDown' ? 0.14 : 0.075);
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp' || (e.key === ' ' && e.shiftKey)) {
        e.preventDefault();
        stepBy(e.key === 'PageUp' ? -0.14 : -0.075);
      } else if (e.key === 'Home') {
        e.preventDefault();
        jumpToChapter(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        jumpToChapter(CHAPTERS.length - 1);
      } else if (e.key >= '1' && e.key <= '4') {
        e.preventDefault();
        jumpToChapter(Number(e.key) - 1);
      } else if (e.key === 'g' || e.key === 'G' || e.key === 'x' || e.key === 'X') {
        e.preventDefault();
        toggleGuts();
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        audio.setEnabled(!audio.isEnabled());
        updateSoundUi();
      }
    },
    { signal },
  );

  // Touch drag & inertia for iPhone / 390x844 (bidirectional flight without fighting Safari chrome).
  let touchActive = false;
  let lastTouchY = 0;
  let touchVel = 0;
  let lastTouchTime = 0;

  canvas.addEventListener(
    'touchstart',
    (e) => {
      if (!entered || e.touches.length !== 1) return;
      const touch = e.touches[0];
      if (!touch) return;
      touchActive = true;
      lastTouchY = touch.clientY;
      touchVel = 0;
      lastTouchTime = performance.now();
    },
    { passive: true, signal },
  );

  canvas.addEventListener(
    'touchmove',
    (e) => {
      if (!entered || !touchActive || e.touches.length !== 1) return;
      const touch = e.touches[0];
      if (!touch) return;
      e.preventDefault();
      const now = performance.now();
      const dy = lastTouchY - touch.clientY;
      const dtMs = Math.max(8, now - lastTouchTime);
      lastTouchY = touch.clientY;
      lastTouchTime = now;
      const step = (dy / Math.max(420, window.innerHeight)) * 0.24;
      stepBy(step);
      touchVel = step / (dtMs / 16.67);
    },
    { passive: false, signal },
  );

  const endTouch = (): void => {
    if (!touchActive) return;
    touchActive = false;
    if (!reduced && Math.abs(touchVel) > 0.0005) {
      stepBy(Math.max(-0.16, Math.min(0.16, touchVel * 8.5)));
    }
  };
  canvas.addEventListener('touchend', endTouch, { passive: true, signal });
  canvas.addEventListener('touchcancel', endTouch, { passive: true, signal });

  // Pointer parallax (desktop)
  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      pointerTarget.set(
        (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1,
        (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1,
      );
    },
    { passive: true, signal },
  );

  // Resize handler
  const onResize = (): void => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    const isNarrow = w < 768;
    const dpr = Math.min(window.devicePixelRatio || 1, isNarrow ? 1.5 : 2);
    camera.aspect = w / h;
    camera.fov = isNarrow ? 56 : 46;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    post.setSize(w, h, dpr);
  };
  window.addEventListener('resize', onResize, { signal });

  const syncChapterUi = (t: number): void => {
    const { chapter, index } = chapterAt(t);
    if (index !== lastChapterIdx) {
      lastChapterIdx = index;
      root.dataset['chapter'] = chapter.id;
      if (counterEl) counterEl.textContent = `${chapter.number} / 0${CHAPTERS.length}`;
      if (chapterNumEl) chapterNumEl.textContent = chapter.number;
      if (chapterYearEl) chapterYearEl.textContent = chapter.year;
      if (chapterTitleEl) chapterTitleEl.textContent = chapter.title;
      if (chapterBodyEl) chapterBodyEl.textContent = chapter.body;
      if (chapterWhisperEl) {
        chapterWhisperEl.textContent = chapter.whisper ?? '';
        chapterWhisperEl.hidden = !chapter.whisper;
      }
      if (railLabel) railLabel.textContent = `${chapter.number} ${chapter.label}`;
      for (const btn of chapterButtons) {
        const active = Number(btn.dataset['jump']) === index;
        btn.dataset['active'] = active ? 'true' : 'false';
        btn.setAttribute('aria-current', active ? 'step' : 'false');
      }
    }

    if (railFill) railFill.style.transform = `scaleY(${Math.max(0.02, t)})`;
    if (scrollCue) scrollCue.style.opacity = String(1 - smoothstep(0.02, 0.1, t));
    if (replayBtn) {
      const showReplay = t > 0.88;
      replayBtn.hidden = !showReplay;
    }
    if (crackHint) {
      const showHint = smoothstep(0.56, 0.62, t) * (1 - smoothstep(0.84, 0.9, t));
      crackHint.style.opacity = String(showHint);
    }
  };

  // Project Stage 03 3D metric pins to screen coordinates on desktop, or clean non-overlapping pills on mobile.
  const syncMetricPins = (t: number): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const isNarrow = w < 768;

    for (const pin of STAGE_THREE_PINS) {
      const el = pinEls.get(pin.id);
      if (!el) continue;
      const [a, b, c, d] = pin.window;
      const vis = smoothstep(a, b, t) * (1 - smoothstep(c, d, t));
      if (vis < 0.02) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        continue;
      }
      el.style.opacity = vis.toFixed(3);
      if (isNarrow) {
        // Mobile-safe: stack cleanly in the upper-middle safe zone without collisions.
        el.style.transform = '';
      } else {
        projVec.set(pin.world[0], pin.world[1], pin.world[2]).project(camera);
        if (projVec.z > 1) {
          el.style.opacity = '0';
          continue;
        }
        const sx = Math.max(260, Math.min(w - 400, (projVec.x * 0.5 + 0.5) * w));
        const sy = Math.max(110, Math.min(h - 350, (-projVec.y * 0.5 + 0.5) * h));
        el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
      }
    }
  };

  // Main render loop
  let rafId = 0;
  let prevNow = performance.now();
  const startNow = prevNow;

  const tick = (now: number): void => {
    rafId = requestAnimationFrame(tick);
    const dt = Math.min(0.05, Math.max(0.001, (now - prevNow) / 1000));
    prevNow = now;
    const time = (now - startNow) / 1000;

    // Smooth cinematic damping along the spline.
    const prevT = currentT;
    if (reduced) {
      currentT = targetT;
    } else {
      const ease = 1 - Math.exp(-dt * 6.5);
      currentT += (targetT - currentT) * ease;
    }
    velocity = (currentT - prevT) / dt;

    // Subtle acoustic shimmer when crossing the 2020 monolith crack forward.
    if (!crossedCrack && currentT > 0.49) {
      crossedCrack = true;
      audio.triggerCrackPulse();
    } else if (crossedCrack && currentT < 0.42) {
      crossedCrack = false;
    }

    // Smooth pointer parallax & Inside/Outside scan sphere expansion.
    pointer.lerp(pointerTarget, Math.min(1, dt * 5));
    const gutsEase = 1 - Math.exp(-dt * 4.5);
    gutsValue += (gutsTarget - gutsValue) * gutsEase;
    if (gutsTarget > 0.5) {
      gutsRadius = Math.min(190, gutsRadius + dt * 95);
    } else {
      gutsRadius = Math.max(0, gutsRadius - dt * 125);
    }

    // Sample camera & astronaut positions along the 3D world spline.
    world.sampleCamera(currentT, camera.aspect, pointer, camPos, camLook);
    camera.position.copy(camPos);
    camera.lookAt(camLook);

    const { bank } = world.sampleAstronaut(currentT, astroPos, astroTan);
    astronaut.update({
      dt,
      time,
      t: currentT,
      velocity,
      pointer,
      position: astroPos,
      tangent: astroTan,
      bank,
      guts: gutsValue,
      reduced,
    });
    astronaut.getWorldAnchor(gutsOrigin);

    const mood = world.update({
      t: currentT,
      time,
      velocity,
      guts: gutsValue,
      gutsRadius,
      gutsOrigin,
      reduced,
    });

    const speedAberration = reduced ? 0 : Math.min(0.0065, Math.abs(velocity) * 0.045);
    post.render({
      time: reduced ? 1 : time,
      bloomStrength: mood.bloomStrength,
      bloomThreshold: mood.bloomThreshold,
      aberration: 0.0007 + speedAberration + gutsValue * 0.0014,
      exposure: mood.exposure,
      guts: gutsValue,
    });

    audio.update(currentT, velocity, gutsValue);
    syncChapterUi(currentT);
    syncMetricPins(currentT);
  };

  syncChapterUi(0);
  rafId = requestAnimationFrame(tick);

  // Enable entry buttons immediately, while still displaying live load progress.
  void Promise.all([astronaut.ready, world.starsReady]).then(() => {
    root.dataset['loaded'] = 'true';
  });

  return () => {
    cancelAnimationFrame(rafId);
    life.abort();
    audio.dispose();
    astronaut.dispose();
    world.dispose();
    post.dispose();
    renderer.dispose();
  };
}
