/**
 * Scroll engine runtime: one requestAnimationFrame loop that reads scrollY and writes
 * only transforms, opacity, visibility and CSS custom properties. The document's height is the
 * timeline length plus one viewport. The journey is a run of stops, one per beat, and each
 * gesture glides to the next one (src/engine/pacing.ts). scrollY is the only clock: every
 * scene draws what it shows from the progress it gets here, never from a camera of its own
 * that lags behind.
 */
import { flashAt, layerStyle, type StageMode } from './layers';
import { createPacer, type Gesture } from './pacing';
import { glOwner } from './renderers';
import { createSettle } from '../scenes/settle';
import {
  activeIndex,
  autopilotSpans,
  createTimeline,
  journeyProgress,
  locate,
  sceneProgress,
  scrollForScene,
  stopPositions,
  type ScenePlacement,
  type Timeline,
  type TimelineConfig,
} from './timeline';

/** Hooks a scene can register. All optional; none of them runs every frame except onProgress. */
export interface SceneHooks {
  /** Once, when the camera gets within one scene. Load heavy code and assets here. */
  onNear?(): void;
  /** The layer became visible (start render loops). */
  onShow?(): void;
  /** The layer became hidden (stop render loops). */
  onHide?(): void;
  /** The scene became the one the visitor is in. */
  onEnter?(): void;
  /** The visitor left the scene. */
  onLeave?(): void;
  /** The camera landed on the scene: its flight is over and it rests between its stops. */
  onRest?(): void;
  /**
   * Every frame while visible, with the scene's progress 0 to 1. Everything the scene shows
   * comes from it, so the copy and the picture never part. Keep it cheap. `offset` is where
   * the camera is from the scene, in scenes: 0 at rest on it, between 0 and 1 in the flight out
   * of it, between -1 and 0 in the flight in (its layer's `--d` in CSS). A scene whose progress
   * is already at 1 in the flight out (its last stop is 1) can play its way out by it.
   */
  onProgress?(progress: number, offset: number): void;
  /**
   * WebGL scenes only (`gl` in the registry): the scene now owns the page's one WebGL
   * context. Build the renderer. It comes while the layer is on screen, usually in the
   * flight towards the scene, so a still has to cover the build (src/scenes/gl-slot.ts).
   */
  onBuild?(): void;
  /**
   * Give the context back, now: draw a last frame into the still, dispose the renderer and
   * lose the context. The next owner builds right after this returns.
   */
  onFree?(): void;
}

export const MODE_CONFIG: Record<StageMode, TimelineConfig> = {
  fly: { step: 1000, zStep: 3000 },
  stack: { step: 600, zStep: 3000 },
  fade: { step: 400, zStep: 3000 },
};

export interface EngineOptions {
  /** Tall element whose height drives the scroll. */
  root: HTMLElement;
  /** Sticky full-screen element holding the layers. */
  stage: HTMLElement;
  /** One element per scene, in journey order, each with data-scene="<id>". */
  layers: HTMLElement[];
  placements: readonly ScenePlacement[];
  /** Called every frame with the overall progress 0 to 1 (header bar). */
  onJourney?(progress: number, activeId: string): void;
  /**
   * Called when the journey comes into view or leaves it. The journey can start below other
   * content (the landing): until the visitor scrolls down to it, nothing runs.
   */
  onStage?(inView: boolean): void;
  /**
   * The journey fades in over one screen of the content before it (the landing's door)
   * instead of scrolling up from below. The root overlaps that screen (CSS) and the stage
   * stays pinned while it fades in.
   */
  entry?: boolean;
  /**
   * The journey sits below the landing and nothing of it loads until the visitor shows intent
   * (`intent()`, issue #98): no scene code, and the stage stays out of the layout
   * (`data-dormant`), so its fonts and images wait too. Reaching the journey counts as intent.
   */
  waitForIntent?: boolean;
  /**
   * The stage's one white flash, over every layer and outside them all, so no flight scales
   * it (ScenePlacement.flash, src/engine/layers.ts `flashAt`).
   */
  flash?: HTMLElement | null;
}

export interface Engine {
  register(id: string, hooks: SceneHooks): void;
  /** The visitor may go on into the journey: it can start loading (see `waitForIntent`). */
  intent(): void;
  /** One gesture down, as if the visitor scrolled (src/engine/pacing.ts, `next`). */
  next(): void;
  mode(): StageMode;
  destroy(): void;
}

/** Where the pacer logs its gestures, when an E2E test asked for it (tests/e2e/pacing.spec.ts). */
const gestureLog = (): Gesture[] | undefined =>
  (window as { __pacerGestures?: Gesture[] }).__pacerGestures;

export function detectMode(win: Window = window): StageMode {
  if (win.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'fade';
  if (win.matchMedia('(max-width: 767px), (pointer: coarse)').matches) return 'stack';
  return 'fly';
}

interface LayerState {
  /** undefined until the first frame writes it (CSS shows the first layer before that). */
  visible: boolean | undefined;
  near: boolean;
  /** The camera rests on the layer (no flight). */
  rest: boolean;
}

export function createEngine(opts: EngineOptions): Engine {
  const { root, stage, layers, placements } = opts;
  const hooks = new Map<string, SceneHooks>();
  const state: LayerState[] = layers.map(() => ({ visible: undefined, near: false, rest: false }));
  let mode: StageMode = detectMode();
  let tl: Timeline = createTimeline(placements, MODE_CONFIG[mode]);
  let active = -1;
  let raf = 0;
  let destroyed = false;
  /** Where the journey starts in the document (0 when it is the whole page). */
  let origin = 0;
  let inView: boolean | undefined;
  /**
   * Going back up out of the journey to the door (entry only): from the first frame above the
   * journey until the door is whole again, or the visitor is back in. The first scene's words
   * and its way in go before the door comes back, so there is only ever one way on.
   */
  let leaving = false;
  /** The scene that owns the page's one WebGL context (src/engine/renderers.ts), or -1. */
  let live = -1;
  const gl = placements.map((s) => s.gl === true);
  let wanted = opts.waitForIntent !== true;
  /** The flash's last opacity, so it is only written when it changes. */
  let white = -1;
  const setFlash = (v: number): void => {
    if (v === white || !opts.flash) return;
    white = v;
    opts.flash.style.opacity = String(v);
    // What is drawn on the white (a thread of light) shows only near full white.
    opts.flash.style.setProperty('--white', String(v));
    opts.flash.style.visibility = v > 0 ? 'visible' : 'hidden';
  };

  /**
   * Laying the whole stage out is a long task on a slow phone: done in the middle of a fling
   * it drops a frame of the landing's scroll. Above the journey it waits until the scroll goes
   * quiet (a visitor reading the door); reaching the journey wakes it at once.
   */
  const settle = createSettle();
  /** The stage joins the layout: its fonts and images can load. */
  const wake = (): void => {
    wanted = true;
    settle.cancel();
    stage.removeAttribute('data-dormant');
  };
  let waking = false;
  const wakeWhenQuiet = (): void => {
    if (waking || !stage.hasAttribute('data-dormant')) return;
    waking = true;
    settle.wait(wake);
  };

  const findOrigin = (): number =>
    root.getBoundingClientRect().top + window.scrollY + (opts.entry ? window.innerHeight : 0);

  const applyHeight = (): void => {
    root.style.height = `calc(${tl.length}px + ${opts.entry ? 200 : 100}vh)`;
    stage.dataset['mode'] = mode;
    origin = findOrigin();
  };

  const call = (j: number, name: keyof Omit<SceneHooks, 'onProgress'>): void => {
    const id = placements[j]?.id;
    if (!id) return;
    hooks.get(id)?.[name]?.();
  };

  /**
   * The pacer's state on the stage, for tests: `data-glide` while a glide
   * plays, `data-stop` (the stop's index) while the page rests on a stop, and `data-ready` once
   * the first frame is drawn (a deep link has already jumped to its scene by then).
   */
  let gliding = false;
  let restsOn: string | undefined;
  let stopCache: { tl: Timeline; origin: number; ys: number[] } | undefined;
  const markState = (): void => {
    if (!stage.hasAttribute('data-ready')) stage.setAttribute('data-ready', '');
    let on = '';
    if (!gliding) {
      if (stopCache?.tl !== tl || stopCache.origin !== origin) {
        stopCache = { tl, origin, ys: stopPositions(tl).map((v) => Math.round(origin + v)) };
      }
      const y = window.scrollY;
      const i = stopCache.ys.findIndex((v) => Math.abs(v - y) <= 2);
      if (i >= 0) on = String(i);
    }
    if (on === restsOn) return;
    restsOn = on;
    if (on) stage.dataset['stop'] = on;
    else delete stage.dataset['stop'];
  };

  const frame = (): void => {
    draw();
    if (!destroyed) markState();
  };

  const draw = (): void => {
    raf = 0;
    if (destroyed) return;
    const raw = window.scrollY - origin;
    const y = Math.max(0, raw);
    const loc = locate(tl, y);
    const now = activeIndex(loc.f);
    // Still above the journey (reading the landing): every layer rests, no hash changes.
    const visible = raw > -window.innerHeight;
    let shown = visible;
    if (opts.entry) {
      // Over the end of the last screen before the journey, the stage fades in on top of it.
      // It waits until the door is half gone, so the door reads clean first.
      // The journey starts at a fractional px and the scroll lands on whole ones: within 1 px
      // of it, the stage is in (otherwise it would stay at 0.999, never taking a tap).
      const span = window.innerHeight * 0.6;
      const fade = raw > -1 ? 1 : Math.min(1, Math.max(0, (raw + span) / span));
      const opacity = fade.toFixed(3);
      const painted = Number(opacity) > 0;
      stage.style.opacity = opacity;
      stage.style.visibility = painted ? '' : 'hidden';
      // Layers set their own pointer-events, so the whole stage opts out while it fades in.
      stage.toggleAttribute('data-entering', fade < 1);
      if (fade < 1 && inView === true) leaving = true;
      else if (fade >= 1 || fade <= 0) leaving = false;
      stage.toggleAttribute('data-leaving', leaving);
      // Nothing on the stage takes focus or a tap while the door comes back, nor while none of
      // it is painted: its layers show under a stage at opacity 0, and the way in there would
      // take a click on what still looks like the door (issue #114).
      stage.inert = leaving || !painted;
      shown = fade >= 1;
    }
    if (shown !== inView) {
      inView = shown;
      opts.onStage?.(shown);
    }
    if (!visible) {
      layers.forEach((el, j) => {
        const st = state[j];
        if (st) st.rest = false;
        if (!st?.visible) return;
        st.visible = false;
        el.style.visibility = 'hidden';
        call(j, 'onHide');
      });
      handOver(-1);
      setFlash(0);
      // Three screens before the journey, once the visitor has shown intent (issue #98), load
      // its first scene only (Start: its controller, start/main and three.js, about 167 KB
      // gzipped), and bring the stage into the layout once the scroll is quiet. With no
      // interaction the landing loads nothing of the journey. The next scene (Horizon's
      // controller) waits until the journey reaches the screen (issue #91).
      if (wanted && raw > -3 * window.innerHeight) {
        prefetch(0, 0);
        wakeWhenQuiet();
      }
      return;
    }
    // Reached without a sign of intent first (a link, a programmatic scroll): it counts. The
    // scenes in reach load first, so their stills are asked for before the stage lays out.
    if (stage.hasAttribute('data-dormant')) {
      prefetch(loc.f, 1);
      wake();
    }

    layers.forEach((el, j) => {
      const s = layerStyle(tl, loc.f, j, mode);
      const st = state[j];
      if (!st) return;
      if (!st.near && Math.abs(j - loc.f) <= 1) {
        st.near = true;
        call(j, 'onNear');
      }
      if (s.visible !== st.visible) {
        const first = st.visible === undefined;
        st.visible = s.visible;
        el.style.visibility = s.visible ? 'visible' : 'hidden';
        if (s.visible || !first) call(j, s.visible ? 'onShow' : 'onHide');
      }
      const rest = s.visible && j === loc.f;
      if (rest !== st.rest) {
        st.rest = rest;
        if (rest) call(j, 'onRest');
      }
      if (!s.visible) return;
      el.style.opacity = String(s.opacity);
      el.style.transform = s.transform;
      el.style.filter = s.filter;
      el.style.setProperty('--r', `${s.radius}px`);
      el.style.pointerEvents = s.interactive ? 'auto' : 'none';
      el.inert = !s.interactive;
      const p = sceneProgress(tl, y, j);
      el.style.setProperty('--p', p.toFixed(4));
      const d = Math.max(-1, Math.min(1, loc.f - j));
      el.style.setProperty('--d', d.toFixed(4));
      const id = placements[j]?.id;
      if (id) hooks.get(id)?.onProgress?.(p, d);
    });

    setFlash(flashAt(tl, loc.f, mode));

    handOver(
      glOwner({ gl, visible: state.map((st) => st.visible === true), f: loc.f, current: live }),
    );

    if (now !== active) {
      if (active >= 0) call(active, 'onLeave');
      active = now;
      call(active, 'onEnter');
      const id = placements[active]?.id ?? '';
      stage.dataset['active'] = id;
      const hash = active === 0 ? '' : `#${id}`;
      if (window.location.hash !== hash) {
        history.replaceState(null, '', hash || window.location.pathname + window.location.search);
      }
    }
    opts.onJourney?.(journeyProgress(tl, y), placements[active]?.id ?? '');
  };

  /** One context at a time: the old owner frees it before the new one builds. */
  function handOver(owner: number): void {
    if (owner === live) return;
    const old = live;
    live = owner;
    if (old >= 0) call(old, 'onFree');
    if (owner >= 0) call(owner, 'onBuild');
  }

  function prefetch(f: number, reach: number): void {
    state.forEach((st, j) => {
      if (!st.near && Math.abs(j - f) <= reach) {
        st.near = true;
        call(j, 'onNear');
      }
    });
  }

  const schedule = (): void => {
    if (!raf) raf = requestAnimationFrame(frame);
  };

  const goToHash = (): void => {
    // Anyone can write the hash: a malformed one (#%E0) is ignored, not thrown.
    let id = '';
    try {
      id = decodeURIComponent(window.location.hash.slice(1));
    } catch {
      return;
    }
    const j = placements.findIndex((s) => s.id === id);
    if (j >= 0) window.scrollTo({ top: origin + scrollForScene(tl, j), behavior: 'instant' });
  };

  /** Keep the visitor in the same place when the staging mode changes. */
  const onModeChange = (): void => {
    const next = detectMode();
    if (next === mode) return;
    const y = window.scrollY - origin;
    if (y < 0) {
      // Still above the journey: nothing to keep in place.
      mode = next;
      tl = createTimeline(placements, MODE_CONFIG[mode]);
      applyHeight();
      schedule();
      return;
    }
    // Same beat of the journey: only the length of a step changes with the mode. A glide cut
    // short by the change lands on the nearest stop, not between two.
    const top = Math.round(y / tl.config.step) * MODE_CONFIG[next].step;
    mode = next;
    tl = createTimeline(placements, MODE_CONFIG[mode]);
    applyHeight();
    window.scrollTo({ top: origin + top, behavior: 'instant' });
    schedule();
  };

  /** Content above the journey can change height (fonts, resize): find its start again. */
  const onResize = (): void => {
    origin = findOrigin();
    schedule();
  };

  const queries = [
    window.matchMedia('(prefers-reduced-motion: reduce)'),
    window.matchMedia('(max-width: 767px), (pointer: coarse)'),
  ];

  applyHeight();
  // Layers are flat siblings (no preserve-3d, which breaks clicks), so the browser paints
  // them in DOM order. Earlier scenes are always nearer the camera: they go on top.
  layers.forEach((el, j) => {
    el.style.zIndex = String(layers.length - j);
  });
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', onResize);
  // Late fonts and images move the journey without a resize event: the page's height tells.
  const grows = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(onResize);
  grows?.observe(document.body);
  window.addEventListener('hashchange', goToHash);
  queries.forEach((q) => q.addEventListener('change', onModeChange));
  // Stops in document px, read on each gesture so they follow resizes and mode changes.
  const pacer = createPacer(
    () => stopPositions(tl).map((y) => Math.round(origin + y)),
    () => mode === 'fade',
    // Everything each span says (`back`, `queue`), not only where it runs: dropping them here
    // once left the passage's pilots without their pace back and their held gestures.
    () => autopilotSpans(tl, origin),
    {
      glide(on) {
        gliding = on;
        stage.toggleAttribute('data-glide', on);
        schedule();
      },
      // Each gesture, for the E2E tests only: they set the array before the page loads.
      gesture: Array.isArray(gestureLog()) ? (g) => void gestureLog()?.push(g) : undefined,
    },
  );
  if (window.location.hash) goToHash();
  schedule();

  return {
    register(id, h) {
      hooks.set(id, h);
      // A scene that registers late catches up with what already happened.
      const j = placements.findIndex((s) => s.id === id);
      const st = state[j];
      if (!st) return;
      if (st.near) h.onNear?.();
      if (st.visible) h.onShow?.();
      if (j === active) h.onEnter?.();
      if (st.rest) h.onRest?.();
      if (j === live) h.onBuild?.();
      schedule();
    },
    intent() {
      if (wanted) return;
      wanted = true;
      schedule();
    },
    next() {
      if (!wanted) {
        wanted = true;
        schedule();
      }
      pacer.next();
    },
    mode: () => mode,
    destroy() {
      settle.cancel();
      handOver(-1);
      // First: stopping a glide tells the watcher, which schedules a frame.
      pacer.destroy();
      destroyed = true;
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', onResize);
      grows?.disconnect();
      window.removeEventListener('hashchange', goToHash);
      queries.forEach((q) => q.removeEventListener('change', onModeChange));
    },
  };
}
