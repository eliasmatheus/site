// Decoration for the landing: a still nebula painted once, a view that pans across it as the
// visitor moves through the page, a light that follows the pointer, a nearer layer of stars and the ringed planet at the door.
// Everything here is optional; the page reads fine without it.
import { nebulaPainter } from './paint';
import { createSettle } from '../scenes/settle';
import {
  drawLight,
  easeToward,
  fadeTrail,
  lightKey,
  pushPoint,
  visibleSpots,
  wanderer,
  type TrailPoint,
} from './trail';
import { stepView, viewTarget, type View } from './view';

/** The panorama is this many screens wide (matches the CSS width of the nebula canvas). */
const PANORAMA = 1.7;
/** Nebula opacity at rest: a dark sky. Moving the view adds up to GLOW_OPACITY more. */
const REST_OPACITY = 0.17;
const GLOW_OPACITY = 0.23;
/** On touch screens one steady light drifts across the sky while no finger is down. */
const WANDER_STRENGTH = 0.6;
/** How long after the last touch the drifting light comes back, in ms. */
const WANDER_DELAY = 1200;
/** Touch screens have no hover, so sliding the view lights up more of the sky. */
const TOUCH_GLOW_OPACITY = 0.45;
/** How much brighter the nebula gets at the door to the journey. */
const DOOR_GLOW = 0.5;

interface Star {
  x: number;
  y: number;
  near: boolean;
  a: number;
}

/** The part of the page being read: the section crossing the middle of the screen. */
function watchSection(ids: readonly string[], onChange: (id: string | null) => void): void {
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) if (e.isIntersecting) onChange(e.target.id);
    },
    { rootMargin: '-45% 0px -45% 0px' },
  );
  for (const id of ids) {
    const el = document.getElementById(id);
    if (el) io.observe(el);
  }
}

export function startSky(): void {
  const stars = document.querySelector<HTMLCanvasElement>('[data-stars]');
  const nebula = document.querySelector<HTMLCanvasElement>('[data-nebula]');
  const light = document.querySelector<HTMLCanvasElement>('[data-nebula-light]');
  const ring = document.querySelector<HTMLCanvasElement>('[data-ring]');
  if (!stars || !nebula || !light || !ring) return;

  // The size of the screen, read on resize only: reading it inside a frame can force a layout.
  let vw = window.innerWidth;
  let vh = window.innerHeight;
  window.addEventListener('resize', () => {
    vw = window.innerWidth;
    vh = window.innerHeight;
  });
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  // The light is the same painting at full strength, seen through soft spots around the
  // pointer. It is drawn into a screen-sized canvas at the painting's own density, and only
  // when it changes: a CSS mask on the wide painting would repaint all of it every frame.
  const glow2d = light.getContext('2d');
  const mask2d = document.createElement('canvas').getContext('2d');
  /** Canvas pixels per CSS pixel of the painting (0 until it is painted). */
  let density = 0;
  let lightDrawn: string | null = null;
  const painter = nebulaPainter(nebula, coarse ? 0.4 : 0.5);
  const painted = (): void => {
    density = nebula.width / (vw * PANORAMA);
    light.width = Math.max(1, Math.round(vw * density));
    light.height = nebula.height;
    lightDrawn = null;
    nebula.dataset['ready'] = '';
    light.dataset['ready'] = '';
  };

  // ---------- the light around the pointer ----------
  const trail: TrailPoint[] = [];
  // A single drifting light for touch screens. It moves smoothly and never blinks.
  const wander: TrailPoint = { x: 0, y: 0, s: 0 };
  let lastPush = 0;
  const lightAt = (x: number, y: number): void => {
    const now = performance.now();
    const head = trail[0];
    if (now - lastPush > 40 || !head) {
      pushPoint(trail, { x, y, s: 1 });
      lastPush = now;
    } else {
      head.x = x;
      head.y = y;
      head.s = 1;
    }
  };
  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'mouse') lightAt(e.clientX, e.clientY);
    },
    { passive: true },
  );
  // On a phone the finger is the pointer: touching and scrolling light the sky under it.
  // Touch events keep firing while the page scrolls (pointer events are cancelled).
  let lastTouch = -Infinity;
  const onTouch = (e: TouchEvent): void => {
    lastTouch = performance.now();
    const t = e.touches[0];
    if (t) lightAt(t.clientX, t.clientY);
  };
  window.addEventListener('touchstart', onTouch, { passive: true });
  window.addEventListener('touchmove', onTouch, { passive: true });

  // ---------- where we look ----------
  let section: string | null = null;
  let pointer: number | null = null;
  let view: View = { x: viewTarget(null, null), glow: 0 };
  watchSection(['about', 'experience', 'projects', 'door'], (id) => {
    section = id;
    if (reduce) {
      view = { x: viewTarget(section, null), glow: 0 };
      paint(performance.now());
    }
  });
  if (!coarse && !reduce) {
    window.addEventListener('pointermove', (e) => (pointer = e.clientX / window.innerWidth), {
      passive: true,
    });
  }
  const panWidth = (): number => vw * (PANORAMA - 1);
  // Leaving the résumé, the nebula brightens: it peaks at the door to the journey, like the
  // lights before a film. Then the journey fades in over it, black.
  // Where the door starts in the page, measured when the layout changes, never in a frame:
  // reading it there would force a layout on every frame of the scroll.
  const door = document.getElementById('door');
  let doorTop = Infinity;
  const measureDoor = (): void => {
    if (door) doorTop = door.getBoundingClientRect().top + window.scrollY;
  };
  measureDoor();
  new ResizeObserver(measureDoor).observe(document.body);
  const approach = (): number => {
    if (!Number.isFinite(doorTop)) return 0;
    const top = (doorTop - window.scrollY) / vh;
    const t = Math.min(1, Math.max(0, 1.2 - top));
    return t * t * (3 - 2 * t);
  };
  // Styles are written only when they change, so a sky at rest costs no style work.
  let moved = '';
  let shown = '';
  function applyView(): void {
    if (!nebula) return;
    const pan = view.x * panWidth();
    const move = `translate3d(${(-pan).toFixed(1)}px, 0, 0)`;
    if (move !== moved) nebula.style.transform = moved = move;
    const glow = coarse ? TOUCH_GLOW_OPACITY : GLOW_OPACITY;
    const lit = Math.min(0.95, REST_OPACITY + glow * view.glow + DOOR_GLOW * approach()).toFixed(3);
    if (lit !== shown) nebula.style.setProperty('--glow', (shown = lit));
    if (!glow2d || !mask2d || !density) return;
    const spots = visibleSpots(wander.s > 0.01 ? [...trail, wander] : trail);
    const key = lightKey(spots, pan);
    if (key === lightDrawn) return;
    lightDrawn = key;
    drawLight(glow2d, mask2d, nebula, spots, pan, density);
  }

  // ---------- nearer stars, a little faster than the nebula ----------
  const sky = stars.getContext('2d');
  const field: Star[] = Array.from({ length: 200 }, () => ({
    x: Math.random(),
    y: Math.random(),
    near: Math.random() < 0.3,
    a: 0.3 + Math.random() * 0.7,
  }));
  function drawStars(now: number): void {
    if (!sky || !stars) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = vw;
    const h = vh;
    if (stars.width !== Math.round(w * dpr) || stars.height !== Math.round(h * dpr)) {
      stars.width = Math.round(w * dpr);
      stars.height = Math.round(h * dpr);
    }
    sky.setTransform(dpr, 0, 0, dpr, 0, 0);
    sky.clearRect(0, 0, w, h);
    sky.fillStyle = '#e9e6df';
    const pan = view.x * panWidth();
    for (const s of field) {
      const depth = s.near ? 1.35 : 1.15;
      const x = (((s.x * w - pan * depth) % w) + w) % w;
      const y = (((s.y * h - window.scrollY * 0.04 * depth) % h) + h) % h;
      const twinkle = reduce ? 1 : 0.6 + 0.4 * Math.sin(now / 900 + s.x * 40);
      sky.globalAlpha = s.a * twinkle;
      const size = s.near ? 1.6 : 1;
      sky.fillRect(x, y, size, size);
    }
    sky.globalAlpha = 1;
  }

  // ---------- the ringed planet at the door ----------
  // Where the journey starts: a planet against the light, a crescent on its limb, its rings
  // bright with the light behind them, the star just past its edge. The black hole stays a
  // surprise for later.
  const rc = ring.getContext('2d');
  let ringVisible = false;
  new IntersectionObserver(([e]) => (ringVisible = !!e?.isIntersecting), {
    rootMargin: '200px',
  }).observe(ring);
  let ringSize = ring.clientWidth;
  new ResizeObserver(([e]) => (ringSize = e?.contentRect.width ?? ringSize)).observe(ring);
  // The planet and its rings never change: they are drawn once into a picture of their own.
  // Each frame copies it and draws only the pulsing star.
  const planet = document.createElement('canvas');
  const pc = planet.getContext('2d');
  function drawPlanet(size: number, dpr: number): void {
    if (!pc) return;
    planet.width = planet.height = Math.round(size * dpr);
    pc.setTransform(dpr, 0, 0, dpr, 0, 0);
    const c = size / 2;
    const r = size * 0.19;
    const tilt = -0.3;
    const rings = (front: boolean): void => {
      pc.save();
      pc.translate(c, c);
      pc.rotate(tilt);
      for (let i = 0; i < 64; i++) {
        const k = i / 64;
        const rr = r * (1.28 + k * 0.95);
        // Bands and a dark gap, like the real thing.
        const band = 0.55 + 0.45 * Math.sin(k * 40) * Math.sin(k * 11 + 1);
        const gap = Math.abs(k - 0.62) < 0.035 ? 0.1 : 1;
        pc.beginPath();
        pc.ellipse(0, 0, rr, rr * 0.2, 0, front ? 0 : Math.PI, front ? Math.PI : 2 * Math.PI);
        pc.strokeStyle = `rgba(226,206,174,${(0.05 + 0.2 * (1 - k)) * band * gap})`;
        pc.lineWidth = 1.3;
        pc.stroke();
      }
      pc.restore();
    };
    rings(false);
    // The planet: lit from behind and above-left, so only a crescent of its limb shows.
    pc.beginPath();
    pc.arc(c, c, r, 0, Math.PI * 2);
    pc.fillStyle = 'rgb(214,192,156)';
    pc.fill();
    pc.beginPath();
    pc.arc(c + r * 0.1, c + r * 0.07, r * 0.985, 0, Math.PI * 2);
    pc.fillStyle = '#060608';
    pc.fill();
    pc.beginPath();
    pc.arc(c, c, r * 1.03, Math.PI * 0.85, Math.PI * 1.6);
    pc.strokeStyle = 'rgba(255,226,186,.35)';
    pc.lineWidth = 2;
    pc.stroke();
    rings(true);
  }
  function drawRing(now: number): void {
    if (!rc || !ring) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = ringSize;
    if (ring.width !== Math.round(size * dpr) || planet.width !== ring.width) {
      ring.width = ring.height = Math.round(size * dpr);
      drawPlanet(size, dpr);
    }
    rc.setTransform(1, 0, 0, 1, 0, 0);
    rc.clearRect(0, 0, ring.width, ring.height);
    rc.drawImage(planet, 0, 0);
    rc.setTransform(dpr, 0, 0, dpr, 0, 0);
    const c = size / 2;
    const r = size * 0.19;
    // The star, just past the planet's edge.
    const sx = c - r * 1.55;
    const sy = c - r * 1.05;
    const pulse = reduce ? 1 : 0.85 + 0.15 * Math.sin(now / 900);
    const glow = rc.createRadialGradient(sx, sy, 0, sx, sy, r * 0.5);
    glow.addColorStop(0, `rgba(255,246,230,${0.95 * pulse})`);
    glow.addColorStop(0.08, `rgba(255,214,160,${0.5 * pulse})`);
    glow.addColorStop(1, 'rgba(255,200,140,0)');
    rc.fillStyle = glow;
    rc.fillRect(sx - r * 0.5, sy - r * 0.5, r, r);
    rc.strokeStyle = `rgba(255,236,210,${0.5 * pulse})`;
    rc.lineWidth = 1;
    rc.beginPath();
    rc.moveTo(sx - r * 0.7, sy);
    rc.lineTo(sx + r * 0.7, sy);
    rc.moveTo(sx, sy - r * 0.45);
    rc.lineTo(sx, sy + r * 0.45);
    rc.stroke();
  }

  function paint(now: number): void {
    applyView();
    drawStars(now);
    if (ringVisible) drawRing(now);
  }

  // The page keeps one live WebGL context (src/engine/renderers.ts). Painting the nebula opens
  // one for a moment, so while a journey scene holds the context, a repaint waits for it, and
  // a painting in flight when a scene takes the context is dropped and done again later.
  let journeyGl = false;
  let stale = false;
  const repaintNebula = (): void => {
    if (journeyGl) {
      stale = true;
      return;
    }
    stale = false;
    void painter.paint().then((ok) => {
      if (ok === null) return;
      if (ok) painted();
      paint(performance.now());
    });
  };
  // The painting runs in a worker (src/landing/paint.ts), but the GPU still has to draw a few
  // million pixels of noise, and inside the first scroll or touch that froze the gesture. The
  // stars and the light start at once; the painting waits until the scroll has been quiet
  // for a moment.
  createSettle().wait(repaintNebula);
  window.addEventListener('journey:gl', (e) => {
    journeyGl = (e as CustomEvent<boolean>).detail;
    if (journeyGl && painter.busy) {
      painter.cancel();
      stale = true;
    }
    if (!journeyGl && stale) repaintNebula();
  });
  // Phones resize on every toolbar show and hide; only a new width needs a new painting.
  let paintedWidth = window.innerWidth;
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    if (window.innerWidth === paintedWidth) return paint(performance.now());
    paintedWidth = window.innerWidth;
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(repaintNebula, 250);
  });

  if (reduce) {
    // A still sky: the view jumps between spots and is redrawn only when something changes.
    const p = wanderer(0, window.innerWidth, window.innerHeight);
    pushPoint(trail, { ...p, s: 0.5 });
    paint(0);
    window.addEventListener('scroll', () => paint(0), { passive: true });
    return;
  }

  let last = performance.now();
  let time = 0;
  let raf = 0;
  // The journey's stage covers the sky once the visitor scrolls past the door.
  let covered = false;
  window.addEventListener('journey:stage', (e) => {
    covered = (e as CustomEvent<boolean>).detail;
    cancelAnimationFrame(raf);
    if (!covered && !document.hidden) {
      last = performance.now();
      raf = requestAnimationFrame(run);
    }
  });
  const run = (now: number): void => {
    const raw = (now - last) / 1000;
    const dt = Math.min(0.05, raw);
    last = now;
    view = stepView(view, viewTarget(section, pointer), dt);
    // The light fades on real time, even when frames are slow.
    fadeTrail(trail, Math.min(0.5, raw));
    time += dt;
    // With a mouse the sky goes dark again at rest; on touch the drifting light fades back
    // in a moment after the finger leaves.
    if (coarse) {
      const p = wanderer(time, vw, vh);
      wander.x = p.x;
      wander.y = p.y;
      const target = now - lastTouch > WANDER_DELAY ? WANDER_STRENGTH : 0;
      wander.s = easeToward(wander.s, target, Math.min(0.5, raw), 1.2);
    }
    paint(now);
    raf = requestAnimationFrame(run);
  };
  raf = requestAnimationFrame(run);
  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(raf);
    if (!document.hidden && !covered) {
      last = performance.now();
      raf = requestAnimationFrame(run);
    }
  });
}

/** Marks the section being read in the side navigation. */
export function trackSections(): void {
  const links = [...document.querySelectorAll<HTMLAnchorElement>('[data-section-nav] a')];
  if (!links.length) return;
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        for (const a of links) {
          if (a.hash === `#${e.target.id}`) a.setAttribute('aria-current', 'true');
          else a.removeAttribute('aria-current');
        }
      }
    },
    { rootMargin: '-40% 0px -55% 0px' },
  );
  for (const a of links) {
    const section = document.getElementById(a.hash.slice(1));
    if (section) io.observe(section);
  }
}
