// Client controller for LOAD PATH (/proposals/neon/).
// Bridges native document scroll, WebGL stage, real SPT footing model,
// live 2021 <-> 2026 retrofit plane, procedural Web Audio, and Work drawer.

import {
  evaluateFooting,
  INITIAL_PHASE2,
  LOAD_CHANGED,
  optimum,
  RANGE_B,
  RANGE_D,
  sptN,
} from '../../models/footing';
import { SoundEngine } from './audio';
import { CHAPTERS } from './content';
import { LoadPathStage } from './stage';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function formatMoney(v: number): string {
  return `$${Math.round(v).toLocaleString('en-US')}`;
}

export function initLoadPath(): () => void {
  const root = document.getElementById('lp-root');
  const canvas = document.getElementById('lp-canvas') as HTMLCanvasElement | null;
  if (!root || !canvas) return () => {};

  const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = reducedQuery.matches;

  let stage: LoadPathStage | null = null;
  try {
    stage = new LoadPathStage(canvas);
    root.dataset['gl'] = 'ready';
  } catch {
    root.dataset['gl'] = 'fallback';
  }

  const sound = new SoundEngine();

  // HUD elements.
  const counterEl = document.getElementById('lp-counter');
  const elevEl = document.getElementById('lp-elev');
  const plumbFill = document.getElementById('lp-plumb-fill');
  const soundBtn = document.getElementById('lp-sound-btn');
  const workBtn = document.getElementById('lp-work-btn');
  const workDrawer = document.getElementById('lp-drawer');
  const drawerCloseBtns = document.querySelectorAll<HTMLElement>('[data-close-drawer]');
  const railButtons = document.querySelectorAll<HTMLButtonElement>('[data-jump-anchor]');
  const copyEmailBtn = document.getElementById('lp-copy-email');

  // Act II: Footing elements.
  const widthInput = document.getElementById('lp-width') as HTMLInputElement | null;
  const depthInput = document.getElementById('lp-depth') as HTMLInputElement | null;
  const widthVal = document.getElementById('lp-width-val');
  const depthVal = document.getElementById('lp-depth-val');
  const pressureVal = document.getElementById('lp-pressure-val');
  const allowVal = document.getElementById('lp-allow-val');
  const sptVal = document.getElementById('lp-spt-val');
  const costVal = document.getElementById('lp-cost-val');
  const statusBadge = document.getElementById('lp-status-badge');
  const pressureBar = document.getElementById('lp-pressure-bar');
  const solveBtn = document.getElementById('lp-solve-btn');
  const resetFootingBtn = document.getElementById('lp-reset-footing-btn');
  const solvedNote = document.getElementById('lp-solved-note');

  // Act III: The Click elements.
  const runCodeBtn = document.getElementById('lp-run-code');
  const codeOutput = document.getElementById('lp-code-output');
  const clickReveal = document.getElementById('lp-click-reveal');

  // Act IV: Live Retrofit elements.
  const retrofitSlider = document.getElementById('lp-retrofit-range') as HTMLInputElement | null;
  const retrofitHandle = document.getElementById('lp-retrofit-handle');
  const retrofitOverlay = document.getElementById('lp-retrofit-stage');
  const playRetrofitBtn = document.getElementById('lp-play-retrofit');
  const preset2021Btn = document.getElementById('lp-preset-2021');
  const preset2026Btn = document.getElementById('lp-preset-2026');
  const metricBundle = document.getElementById('lp-m-bundle');
  const metricTests = document.getElementById('lp-m-tests');
  const metricUi = document.getElementById('lp-m-ui');
  const metricAngular = document.getElementById('lp-m-angular');
  const retrofitYearTag = document.getElementById('lp-retrofit-year');

  // State.
  let currentB: number = INITIAL_PHASE2.B;
  let currentD: number = INITIAL_PHASE2.D;
  let wasSolved = false;
  let clickTriggered = false;
  let retrofitProgress = 0.22; // 0 = 2021, 1 = 2026
  let animTweenId = 0;
  let retrofitTweenId = 0;
  let scrollT = 0;

  const opt = optimum();

  function updateFootingUI(playFeedback = false): void {
    const res = evaluateFooting(LOAD_CHANGED, currentB, currentD);
    const ratio = res.q / Math.max(1, res.sigma);

    if (widthInput) widthInput.value = currentB.toFixed(2);
    if (depthInput) depthInput.value = currentD.toFixed(2);
    if (widthVal) widthVal.textContent = `${currentB.toFixed(2)} m`;
    if (depthVal) depthVal.textContent = `-${currentD.toFixed(2)} m`;
    if (pressureVal) pressureVal.textContent = `${Math.round(res.q)} kPa`;
    if (allowVal) allowVal.textContent = `${Math.round(res.sigma)} kPa`;
    if (sptVal) sptVal.textContent = `N = ${Math.round(sptN(currentD))}`;
    if (costVal) {
      const pct = Math.max(0, Math.round(res.aboveOptimum * 100));
      costVal.textContent =
        res.status === 'ok'
          ? `${formatMoney(res.cost.total)} (optimal)`
          : res.status === 'fail'
            ? `${formatMoney(res.cost.total)} (unsafe)`
            : `${formatMoney(res.cost.total)} (+${pct}%)`;
    }

    if (statusBadge) {
      statusBadge.dataset['state'] = res.status;
      statusBadge.textContent =
        res.status === 'fail'
          ? 'Failing soil capacity'
          : res.status === 'over'
            ? 'Safe, over-budget'
            : 'Safe equilibrium';
    }

    if (pressureBar) {
      pressureBar.style.setProperty('--fill', `${clamp(ratio * 68, 6, 100).toFixed(1)}%`);
      pressureBar.dataset['state'] = res.status;
    }

    if (solvedNote) {
      solvedNote.dataset['visible'] = res.status === 'ok' ? 'true' : 'false';
    }

    if (playFeedback) {
      sound.playTick(res.status === 'fail' ? 420 : res.status === 'ok' ? 1040 : 720);
      if (res.status === 'ok' && !wasSolved) {
        sound.playHarmonic(293.66);
      }
    }
    wasSolved = res.status === 'ok';

    stage?.setState({
      footing: { B: currentB, D: currentD, ratio, status: res.status },
    });
  }

  function updateRetrofitUI(p: number, playTick = false): void {
    retrofitProgress = clamp(p, 0, 1);
    if (retrofitSlider) {
      retrofitSlider.value = String(Math.round(retrofitProgress * 100));
    }

    // Plane sweeps left (0% = 2021) to right (100% = 2026), matching the slider direction 1:1.
    const handlePct = retrofitProgress * 100;
    if (retrofitHandle) {
      retrofitHandle.style.left = `${clamp(handlePct, 4, 96).toFixed(2)}%`;
    }

    // Interpolate real audited Rainforest metrics smoothly across 2021 -> 2026.
    const bundleKb = Math.round(1220 - (1220 - 81) * Math.pow(retrofitProgress, 1.35));
    const tests = Math.round(2960 * Math.pow(retrofitProgress, 1.2));
    const uiSystems =
      retrofitProgress < 0.35 ? 4 : retrofitProgress < 0.68 ? 3 : retrofitProgress < 0.9 ? 2 : 1;
    const ngVer = Math.round(8 + (22 - 8) * retrofitProgress);

    if (metricBundle) {
      metricBundle.textContent =
        bundleKb >= 1000 ? `${(bundleKb / 1000).toFixed(2)} MB` : `${bundleKb} kB`;
    }
    if (metricTests) {
      metricTests.textContent = tests.toLocaleString('en-US');
    }
    if (metricUi) {
      metricUi.textContent = uiSystems === 1 ? '1 unified' : `${uiSystems} competing`;
    }
    if (metricAngular) {
      metricAngular.textContent = `Angular v${ngVer}`;
    }
    if (retrofitYearTag) {
      const yr = Math.round(2021 + 5 * retrofitProgress);
      retrofitYearTag.textContent =
        retrofitProgress > 0.95 ? '2026  Rebuilt live' : `${yr}  In progress`;
      retrofitYearTag.dataset['done'] = retrofitProgress > 0.92 ? 'true' : 'false';
    }

    if (playTick) {
      sound.playTick(540 + retrofitProgress * 460);
    }

    stage?.setState({ retrofitSplit: retrofitProgress });
  }

  function triggerClickMoment(manual = false): void {
    if (clickTriggered) return;
    clickTriggered = true;
    if (codeOutput) codeOutput.dataset['visible'] = 'true';
    if (clickReveal) clickReveal.dataset['visible'] = 'true';
    if (runCodeBtn) {
      runCodeBtn.textContent = 'Executed  0 errors';
      runCodeBtn.setAttribute('aria-pressed', 'true');
    }
    stage?.setState({ clickPhase: 1 });
    if (manual) {
      sound.playHarmonic(392.0);
    }
  }

  // Measure exact normalized scroll positions of each section so 3D camera anchors match DOM 1:1.
  let sectionAnchors: number[] = CHAPTERS.map((c) => c.anchor);
  const sections = CHAPTERS.map((c) => document.getElementById(c.id));

  function measureAnchors(): void {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    sectionAnchors = sections.map((sec, idx) => {
      if (!sec) return CHAPTERS[idx]?.anchor ?? 0;
      if (idx === 0) return 0;
      if (idx === sections.length - 1) return 1;
      const centerScroll = sec.offsetTop + Math.max(0, sec.offsetHeight - window.innerHeight) * 0.5;
      return clamp(centerScroll / maxScroll, 0, 1);
    });
    stage?.setAnchors(sectionAnchors);
  }

  // === Native Document Scroll Engine ===
  function readScroll(): void {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    scrollT = clamp(window.scrollY / maxScroll, 0, 1);

    stage?.setState({ scrollT });

    const clickAnchor = sectionAnchors[2] ?? 0.52;
    // Trigger The Click automatically as visitor enters Act III if not already clicked.
    if (!clickTriggered && scrollT > clickAnchor - 0.03) {
      triggerClickMoment(false);
    } else if (clickTriggered && scrollT < clickAnchor - 0.14) {
      clickTriggered = false;
      if (codeOutput) codeOutput.dataset['visible'] = 'false';
      if (clickReveal) clickReveal.dataset['visible'] = 'false';
      if (runCodeBtn) {
        runCodeBtn.textContent = 'Run line';
        runCodeBtn.setAttribute('aria-pressed', 'false');
      }
      stage?.setState({ clickPhase: 0 });
    }

    // Determine active chapter from nearest measured anchor.
    let activeIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < sectionAnchors.length; i++) {
      const a = sectionAnchors[i] ?? 0;
      const d = Math.abs(scrollT - a);
      if (d < bestDist) {
        bestDist = d;
        activeIdx = i;
      }
    }
    const active = CHAPTERS[activeIdx] ?? CHAPTERS[0];
    if (active) {
      if (counterEl) counterEl.textContent = `${active.index} / 0${CHAPTERS.length}`;
      if (elevEl) elevEl.textContent = active.elevation;
    }

    if (plumbFill) {
      plumbFill.style.transform = `scaleY(${clamp(scrollT, 0.02, 1).toFixed(4)})`;
    }

    railButtons.forEach((btn, idx) => {
      btn.dataset['active'] = idx === activeIdx ? 'true' : 'false';
      btn.setAttribute('aria-current', idx === activeIdx ? 'step' : 'false');
    });

    const footingAnchor = sectionAnchors[1] ?? 0.25;
    const footingStress = Math.abs(scrollT - footingAnchor) < 0.14 && !wasSolved ? 1 : 0;
    sound.setAtmosphere(scrollT, footingStress);
  }

  // === Event Listeners ===
  const onScroll = (): void => {
    readScroll();
  };
  window.addEventListener('scroll', onScroll, { passive: true });

  const onResize = (): void => {
    stage?.resize(window.innerWidth, window.innerHeight);
    measureAnchors();
    readScroll();
  };
  window.addEventListener('resize', onResize, { passive: true });

  const onPointerMove = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return;
    const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    const ny = -((e.clientY / Math.max(1, window.innerHeight)) * 2 - 1);
    stage?.setState({ pointerX: nx, pointerY: ny });
  };
  window.addEventListener('pointermove', onPointerMove, { passive: true });

  const onReducedChange = (e: MediaQueryListEvent): void => {
    reducedMotion = e.matches;
    stage?.setState({ reducedMotion });
  };
  reducedQuery.addEventListener('change', onReducedChange);

  // Sound toggle.
  soundBtn?.addEventListener('click', () => {
    const on = sound.toggle();
    soundBtn.setAttribute('aria-pressed', String(on));
    soundBtn.textContent = on ? 'Sound on' : 'Sound off';
    if (on) {
      sound.setAtmosphere(scrollT, 0);
    }
  });

  // Work drawer (10-second recruiter access).
  function setDrawerOpen(open: boolean): void {
    if (!workDrawer) return;
    workDrawer.dataset['open'] = open ? 'true' : 'false';
    workDrawer.setAttribute('aria-hidden', open ? 'false' : 'true');
    workBtn?.setAttribute('aria-expanded', String(open));
    document.body.style.overflow = open ? 'hidden' : '';
    sound.playTick(open ? 780 : 520);
  }

  workBtn?.addEventListener('click', () => setDrawerOpen(true));
  document.getElementById('lp-horizon-work')?.addEventListener('click', () => setDrawerOpen(true));
  drawerCloseBtns.forEach((btn) => btn.addEventListener('click', () => setDrawerOpen(false)));

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && workDrawer?.dataset['open'] === 'true') {
      setDrawerOpen(false);
    }
  };
  window.addEventListener('keydown', onKeyDown);

  // Copy email helper in drawer.
  copyEmailBtn?.addEventListener('click', () => {
    void navigator.clipboard?.writeText('eliasmatheus@hotmail.com').then(() => {
      if (copyEmailBtn) {
        copyEmailBtn.textContent = 'Copied';
        window.setTimeout(() => {
          copyEmailBtn.textContent = 'Copy';
        }, 1800);
      }
    });
  });

  // Chapter rail navigation & Return to top.
  railButtons.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      const anchor = sectionAnchors[idx] ?? Number(btn.dataset['jumpAnchor'] ?? 0);
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      window.scrollTo({
        top: Math.round(anchor * maxScroll),
        behavior: reducedMotion ? 'auto' : 'smooth',
      });
      sound.playTick(680);
    });
  });

  document.getElementById('lp-return-top')?.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
    sound.playTick(680);
  });

  // Footing interactive sliders & auto-solve.
  widthInput?.addEventListener('input', () => {
    cancelAnimationFrame(animTweenId);
    currentB = clamp(Number(widthInput.value), RANGE_B.min, RANGE_B.max);
    updateFootingUI(true);
  });

  depthInput?.addEventListener('input', () => {
    cancelAnimationFrame(animTweenId);
    currentD = clamp(Number(depthInput.value), RANGE_D.min, RANGE_D.max);
    updateFootingUI(true);
  });

  solveBtn?.addEventListener('click', () => {
    cancelAnimationFrame(animTweenId);
    const startB = currentB;
    const startD = currentD;
    const targetB = opt.B;
    const targetD = opt.D;

    if (reducedMotion) {
      currentB = targetB;
      currentD = targetD;
      updateFootingUI(true);
      return;
    }

    const t0 = performance.now();
    const dur = 1150;
    const step = (now: number): void => {
      const u = clamp((now - t0) / dur, 0, 1);
      const ease = 1 - Math.pow(1 - u, 3);
      currentB = startB + (targetB - startB) * ease;
      currentD = startD + (targetD - startD) * ease;
      updateFootingUI(false);
      if (u < 1) {
        animTweenId = requestAnimationFrame(step);
      } else {
        updateFootingUI(true);
      }
    };
    animTweenId = requestAnimationFrame(step);
  });

  resetFootingBtn?.addEventListener('click', () => {
    cancelAnimationFrame(animTweenId);
    currentB = INITIAL_PHASE2.B;
    currentD = INITIAL_PHASE2.D;
    wasSolved = false;
    updateFootingUI(true);
  });

  // Act III Run code button.
  runCodeBtn?.addEventListener('click', () => {
    triggerClickMoment(true);
  });

  // Act IV Retrofit slider, presets, auto-play, and direct horizontal drag on the 3D stage.
  retrofitSlider?.addEventListener('input', () => {
    cancelAnimationFrame(retrofitTweenId);
    updateRetrofitUI(Number(retrofitSlider.value) / 100, true);
  });

  preset2021Btn?.addEventListener('click', () => {
    cancelAnimationFrame(retrofitTweenId);
    updateRetrofitUI(0, true);
  });

  preset2026Btn?.addEventListener('click', () => {
    cancelAnimationFrame(retrofitTweenId);
    updateRetrofitUI(1, true);
    sound.playHarmonic(329.63);
  });

  playRetrofitBtn?.addEventListener('click', () => {
    cancelAnimationFrame(retrofitTweenId);
    const start = retrofitProgress > 0.92 ? 0 : retrofitProgress;
    if (reducedMotion) {
      updateRetrofitUI(1, true);
      sound.playHarmonic(329.63);
      return;
    }
    const t0 = performance.now();
    const dur = 1600;
    const step = (now: number): void => {
      const u = clamp((now - t0) / dur, 0, 1);
      const ease = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      updateRetrofitUI(start + (1 - start) * ease, false);
      if (u < 1) {
        retrofitTweenId = requestAnimationFrame(step);
      } else {
        sound.playHarmonic(329.63);
      }
    };
    retrofitTweenId = requestAnimationFrame(step);
  });

  // Direct horizontal drag on the 3D retrofit viewport window (touch-action: pan-y keeps vertical scroll free!).
  if (retrofitOverlay) {
    let dragging = false;
    let cachedRect: DOMRect | null = null;

    const applyClientX = (clientX: number): void => {
      if (!cachedRect || cachedRect.width <= 0) return;
      const frac = clamp((clientX - cachedRect.left) / cachedRect.width, 0, 1);
      // Sweeping left -> right expands the 2026 rebuilt structure across the floor.
      updateRetrofitUI(frac, true);
    };

    retrofitOverlay.addEventListener('pointerdown', (e) => {
      cancelAnimationFrame(retrofitTweenId);
      dragging = true;
      cachedRect = retrofitOverlay.getBoundingClientRect();
      retrofitOverlay.setPointerCapture(e.pointerId);
      applyClientX(e.clientX);
    });

    retrofitOverlay.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      applyClientX(e.clientX);
    });

    const endDrag = (): void => {
      dragging = false;
      cachedRect = null;
    };
    retrofitOverlay.addEventListener('pointerup', endDrag);
    retrofitOverlay.addEventListener('pointercancel', endDrag);
  }

  // Initial paint sync.
  stage?.setState({ reducedMotion });
  measureAnchors();
  updateFootingUI(false);
  updateRetrofitUI(retrofitProgress, false);
  readScroll();

  return () => {
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('keydown', onKeyDown);
    reducedQuery.removeEventListener('change', onReducedChange);
    cancelAnimationFrame(animTweenId);
    cancelAnimationFrame(retrofitTweenId);
    stage?.dispose();
    sound.dispose();
  };
}
