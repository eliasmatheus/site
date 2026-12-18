// The director: one gesture moves the camera one stop, and the camera never jumps. It owns the
// lamp (pointer or finger), the pokes in the sand and the hard band, the world-locked overlays
// (ruler, log labels, code, building) and the cards.

import { copy, stops, strata, type Stop, type StopId } from './content';
import { Stage, type Poke } from './stage';
import { Sound } from './sound';
import { TEST_HOOKS } from '../../testing/hooks';

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const touchFirst = window.matchMedia('(hover: none) and (pointer: coarse)').matches;

const CRT = { x: 0, y: -12.55 };
const HARD = { top: -4.0, bottom: -4.32 };
const SAND = { top: -4.32, bottom: -6.6 };

function stopAt(i: number): Stop {
  const s = stops[Math.max(0, Math.min(stops.length - 1, i))];
  if (!s) throw new Error('no stops');
  return s;
}

const easeInOutQuint = (t: number): number => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2);
const easeInOutCubic = (t: number): number => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function isMobile(): boolean {
  return window.innerWidth < 760;
}

function vhOf(s: Stop): number {
  return isMobile() && s.vhMobile ? s.vhMobile : s.vh;
}

function xOf(s: Stop): number {
  return isMobile() && s.xMobile ? s.xMobile : 0;
}

function lampRest(s: Stop): [number, number] {
  return isMobile() ? s.lampMobile : s.lamp;
}

export function start(): void {
  const canvas = document.getElementById('gt-canvas') as HTMLCanvasElement | null;
  if (!canvas) return;
  const stage = Stage.create(canvas);
  document.documentElement.classList.toggle('gt-nogl', !stage);
  document.documentElement.classList.toggle('gt-touch', touchFirst);
  const sound = new Sound();

  const q = <T extends Element>(sel: string): T | null => document.querySelector<T>(sel);
  const cards = new Map<StopId, HTMLElement>();
  document.querySelectorAll<HTMLElement>('[data-stop]').forEach((el) => {
    cards.set(el.dataset['stop'] as StopId, el);
  });
  const depthEl = q<HTMLElement>('#gt-depth');
  const countEl = q<HTMLElement>('#gt-count');
  const nextBtn = q<HTMLButtonElement>('#gt-next');
  const soundBtn = q<HTMLButtonElement>('#gt-sound');
  const ruler = q<HTMLElement>('#gt-ruler');
  const world = q<SVGSVGElement>('#gt-world');
  const code = q<HTMLElement>('#gt-code');
  const marks = new Map<string, HTMLButtonElement>();
  document.querySelectorAll<HTMLButtonElement>('[data-mark]').forEach((b) => {
    marks.set(b.dataset['mark'] ?? '', b);
  });
  const logLabels = [...document.querySelectorAll<HTMLElement>('[data-depth]')];
  const rails = [...document.querySelectorAll<HTMLButtonElement>('[data-goto]')];
  const desertResult = q<HTMLElement>('#gt-desert-result');

  // ---- camera state ----
  // A layer can be linked directly: /proposals/opus/#desert
  const linked = stops.findIndex((s) => `#${s.id}` === window.location.hash);
  let index = Math.max(0, linked);
  let from = stopAt(index);
  let to = stopAt(index);
  let t0 = 0;
  let dur = 0.001;
  let camY = from.y;
  let camX = xOf(from);
  let vh = vhOf(from);
  let lastCamY = camY;
  let shake = 0;
  let shakeAt = -10;
  const clock0 = performance.now();
  // Film mode (test builds only, ?film): a virtual clock that a script advances frame by frame,
  // so a recording stays smooth however slow the machine is.
  const film = TEST_HOOKS && new URLSearchParams(window.location.search).has('film');
  let filmT = 0;
  const now = (): number => (film ? filmT : (performance.now() - clock0) / 1000);

  // Timers on the same clock as the camera.
  const timers: { at: number; id: number; fn: () => void }[] = [];
  let timerId = 0;
  const later = (fn: () => void, seconds: number): number => {
    timers.push({ at: now() + seconds, id: ++timerId, fn });
    return timerId;
  };
  const cancel = (id: number): void => {
    const i = timers.findIndex((t) => t.id === id);
    if (i >= 0) timers.splice(i, 1);
  };
  const runTimers = (): void => {
    const t = now();
    for (const timer of timers.filter((x) => x.at <= t)) {
      cancel(timer.id);
      timer.fn();
    }
  };

  // ---- lamp ----
  let lampX = lampRest(from)[0];
  let lampY = from.y + lampRest(from)[1];
  let lampTarget: [number, number] | null = null;
  let lampActiveAt = -10;

  // ---- events ----
  const pokes: Poke[] = [];
  let sandPokes = 0;
  let click = 0;
  let clickTriggered = false;
  let clickTimer = 0;

  const W = (): number => window.innerWidth;
  const H = (): number => window.innerHeight;
  const scale = (): number => H() / vh;
  const toScreen = (x: number, y: number): [number, number] => [
    W() / 2 + (x - camX) * scale(),
    H() / 2 - (y - camY) * scale(),
  ];
  const toWorld = (sx: number, sy: number): [number, number] => [
    camX + (sx - W() / 2) / scale(),
    camY - (sy - H() / 2) / scale(),
  ];

  function moving(): boolean {
    return now() - t0 < dur;
  }

  function go(i: number): void {
    const target = Math.max(0, Math.min(stops.length - 1, i));
    if (target === index && !moving()) return;
    // The plunge is autopilot: it cannot be interrupted, only rewound once it lands.
    if (moving() && from.id === 'surface' && to.id === 'bedrock') return;
    from = { ...stopAt(index), y: camY, vh, vhMobile: vh, xMobile: camX };
    to = stopAt(target);
    const plunge = index === 0 && target === 1;
    const rewind = index === 1 && target === 0;
    dur = reduced ? 0.001 : plunge ? to.duration : rewind ? 2.0 : to.duration;
    if (Math.abs(target - index) > 1 && !reduced) dur = Math.max(dur, 1.8);
    t0 = now();
    index = target;
    lampTarget = null;
    setCards();
    const hash = target === 0 ? ' ' : `#${to.id}`;
    window.history.replaceState(null, '', hash === ' ' ? window.location.pathname : hash);
    if (to.id === 'click' && !clickTriggered) {
      cancel(clickTimer);
      clickTimer = later(() => triggerClick(), dur + 2.4);
    }
    document.documentElement.classList.toggle('gt-plunged', plunge);
    if (plunge) {
      later(() => {
        shakeAt = now();
        shake = reduced ? 0 : 0.07;
        sound.land();
      }, dur);
    }
  }

  function setCards(): void {
    const id = stopAt(index).id;
    for (const [key, el] of cards) {
      const on = key === id;
      el.classList.toggle('is-on', on);
      el.toggleAttribute('inert', !on);
      el.setAttribute('aria-hidden', on ? 'false' : 'true');
    }
    rails.forEach((r, i) => r.setAttribute('aria-current', i === index ? 'step' : 'false'));
    if (countEl)
      countEl.textContent = `${String(index + 1).padStart(2, '0')} / ${String(stops.length).padStart(2, '0')}`;
    document.documentElement.dataset['stop'] = id;
    if (nextBtn) nextBtn.hidden = index === stops.length - 1;
  }

  // ---- pokes ----
  function poke(x: number, y: number): void {
    const t = now();
    if (y < SAND.top && y > SAND.bottom) {
      pokes.push({ x, y, t, kind: 1 });
      sandPokes++;
      sound.thud();
      if (desertResult && sandPokes >= 1) desertResult.classList.add('is-on');
    } else if (y <= HARD.top + 0.05 && y >= HARD.bottom - 0.05) {
      pokes.push({ x, y: Math.min(HARD.top - 0.03, Math.max(HARD.bottom + 0.03, y)), t, kind: 2 });
      sound.strike();
      shakeAt = t;
      shake = reduced ? 0 : 0.025;
      triggerClick();
    }
    if (pokes.length > 12) pokes.splice(0, pokes.length - 12);
  }

  function triggerClick(): void {
    if (clickTriggered) return;
    clickTriggered = true;
    document.documentElement.classList.add('gt-clicked');
    cancel(clickTimer);
    code?.classList.add('is-error');
    later(
      () => {
        code?.classList.remove('is-error');
        code?.classList.add('is-fixed');
        const t = now();
        pokes.push({ x: 0.15, y: (HARD.top + HARD.bottom) / 2, t, kind: 2 });
        sound.strike();
        clickRampAt = t;
      },
      reduced ? 0.2 : 1.3,
    );
  }
  let clickRampAt = -1;

  // ---- input ----
  let wheelAcc = 0;
  let lastWheel = 0;
  let wheelLockUntil = 0;
  window.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const t = now();
      if (t - lastWheel > 0.25) wheelAcc = 0;
      lastWheel = t;
      if (t < wheelLockUntil || moving()) {
        wheelLockUntil = Math.max(wheelLockUntil, t + 0.18);
        return;
      }
      wheelAcc += e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
      if (Math.abs(wheelAcc) > 45) {
        go(index + Math.sign(wheelAcc));
        wheelAcc = 0;
        wheelLockUntil = t + 0.35;
      }
    },
    { passive: false },
  );

  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLElement && e.target.closest('input, textarea')) return;
    if (['ArrowDown', 'PageDown', ' '].includes(e.key)) {
      if (e.key === ' ' && e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      go(index + 1);
    } else if (['ArrowUp', 'PageUp'].includes(e.key)) {
      e.preventDefault();
      go(index - 1);
    } else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(stops.length - 1);
  });

  const surface = document.getElementById('gt-surface');
  let touch: { x: number; y: number; t: number; id: number } | null = null;
  surface?.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') {
      if (e.button !== 0) return;
      const [x, y] = toWorld(e.clientX, e.clientY);
      poke(x, y);
      return;
    }
    touch = { x: e.clientX, y: e.clientY, t: now(), id: e.pointerId };
    lampTarget = toWorld(e.clientX, e.clientY - 70);
    lampActiveAt = now();
  });
  surface?.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') {
      lampTarget = toWorld(e.clientX, e.clientY);
      lampActiveAt = now();
      return;
    }
    if (!touch || touch.id !== e.pointerId) return;
    // The lamp sits above the finger so the finger does not hide it.
    lampTarget = toWorld(e.clientX, e.clientY - 70);
    lampActiveAt = now();
  });
  const endTouch = (e: PointerEvent): void => {
    if (!touch || touch.id !== e.pointerId) return;
    const dx = e.clientX - touch.x;
    const dy = e.clientY - touch.y;
    const dt = now() - touch.t;
    touch = null;
    if (Math.abs(dy) > 45 && Math.abs(dy) > Math.abs(dx) * 1.2 && dt < 1.2) {
      go(index + (dy < 0 ? 1 : -1));
    } else if (Math.hypot(dx, dy) < 12) {
      const [x, y] = toWorld(e.clientX, e.clientY);
      poke(x, y);
    }
  };
  surface?.addEventListener('pointerup', endTouch);
  surface?.addEventListener('pointercancel', () => (touch = null));
  surface?.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse') lampActiveAt = now() - 1.6;
  });

  nextBtn?.addEventListener('click', () => go(index + 1));
  rails.forEach((r) => r.addEventListener('click', () => go(Number(r.dataset['goto']))));
  q('#gt-again')?.addEventListener('click', () => {
    clickTriggered = false;
    document.documentElement.classList.remove('gt-clicked');
    click = 0;
    clickRampAt = -1;
    code?.classList.remove('is-error', 'is-fixed');
    desertResult?.classList.remove('is-on');
    sandPokes = 0;
    pokes.length = 0;
    go(0);
  });
  for (const [kind, b] of marks) {
    b.addEventListener('click', (e) => {
      // A mouse click already poked through the surface below; keyboard and taps land here.
      if (e.detail > 0 && !touchFirst) return;
      const p = kind === 'sand' ? { x: 0.75, y: -5.45 } : { x: 1.9, y: -4.16 };
      poke(p.x + (Math.random() - 0.5) * 0.2, p.y);
    });
  }
  soundBtn?.addEventListener('click', () => {
    const on = sound.toggle();
    soundBtn.textContent = on ? copy.header.soundOn : copy.header.soundOff;
    soundBtn.setAttribute('aria-pressed', String(on));
  });

  window.addEventListener('resize', () => {
    stage?.resize();
    vh = vhOf(stopAt(index));
  });
  stage?.resize();
  setCards();
  if (stopAt(index).id === 'click') {
    clickTimer = later(() => triggerClick(), 2.4);
  }
  document.documentElement.classList.add('gt-ready');

  // ---- overlays ----
  const place = (el: Element, x: number, y: number): void => {
    const [sx, sy] = toScreen(x, y);
    (el as HTMLElement).style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
  };

  function yearAt(y: number): string {
    if (y > 0.2) return copy.surface.kicker.split(' · ').pop() ?? '';
    for (const s of strata) {
      const next = strata[strata.indexOf(s) + 1];
      if (!next || y > next.top) return s.years;
    }
    return '';
  }

  // ---- frame ----
  let last = now();
  let landedAt = -1;
  function frame(): void {
    const t = now();
    const dt = Math.min(0.1, t - last);
    last = t;
    runTimers();
    if (!film) stage?.adapt(dt);

    const k = Math.min(1, (t - t0) / dur);
    const plunging = from.id === 'surface' && to.id === 'bedrock';
    const e = plunging ? easeInOutQuint(k) : easeInOutCubic(k);
    camY = from.y + (to.y - from.y) * e;
    vh = vhOf(from) + (vhOf(to) - vhOf(from)) * e;
    camX = xOf(from) + (xOf(to) - xOf(from)) * e;
    const vel = (camY - lastCamY) / Math.max(dt, 1 / 240);
    lastCamY = camY;
    if (k >= 1 && landedAt < t0) landedAt = t;

    // shake
    const st = t - shakeAt;
    const sh = shake * Math.exp(-st * 6) * Math.sin(st * 48);
    const jitter = reduced ? 0 : Math.min(0.02, Math.abs(vel) * 0.002) * (Math.random() - 0.5);

    // lamp
    const rest = lampRest(to);
    const idle = t - lampActiveAt > 2.2;
    const drift = reduced ? [0, 0] : [Math.sin(t * 0.37) * 0.25, Math.sin(t * 0.23 + 1) * 0.15];
    let target: [number, number];
    if (!idle && lampTarget) target = lampTarget;
    else target = [camX + rest[0] + (drift[0] ?? 0), camY + rest[1] + (drift[1] ?? 0)];
    if (moving()) target = [camX + rest[0], camY + rest[1]];
    const ls = 1 - Math.exp(-dt * (idle ? 1.6 : 9));
    lampX += (target[0] - lampX) * ls;
    lampY += (target[1] - lampY) * ls;
    if (moving()) lampY = camY + rest[1] + (lampY - camY - rest[1]) * 0.5;

    // click glow
    if (clickRampAt > 0) click = smooth(clickRampAt, clickRampAt + 0.8, t);
    const ambient =
      stopAt(index).ambient * (moving() ? e : 1) +
      (to.ambient === 0 && from.ambient > 0 ? (1 - e) * from.ambient : 0);
    const crtNear = Math.exp(-((lampX - CRT.x) ** 2 + (lampY - CRT.y) ** 2) * 1.2);
    const stakeVis = to.id === 'arrival' ? 1 - e : from.id === 'arrival' ? e : 1;

    sound.speed(vel);
    stage?.draw({
      camX: camX + sh * 0.3,
      camY: camY + sh + jitter,
      vh,
      time: t,
      lamp: [lampX, lampY, 1],
      ambient: Math.max(0, Math.min(1, ambient)),
      velocity: reduced ? 0 : vel,
      stake: Math.max(0, stakeVis),
      click: Math.max(click, to.id === 'arrival' ? e : 0),
      crt: 0.25 + 0.75 * crtNear,
      motion: reduced ? 0 : 1,
      pokes,
    });

    // overlays follow the world
    if (depthEl) {
      const d = Math.max(0, -camY);
      depthEl.textContent = camY > 0.3 ? 'Station 0' : `−${d.toFixed(1)} m · ${yearAt(camY)}`;
    }
    if (ruler) {
      const s = scale();
      ruler.style.setProperty('--m', `${s.toFixed(2)}px`);
      ruler.style.setProperty('--y0', `${(H() / 2 + camY * s).toFixed(1)}px`);
    }
    for (const el of logLabels) {
      const sy = toScreen(0, Number(el.dataset['depth']))[1];
      el.style.transform = `translate3d(0, ${sy.toFixed(1)}px, 0)`;
    }
    if (code) place(code, 0, (HARD.top + HARD.bottom) / 2);
    for (const [kind, b] of marks)
      place(b, kind === 'sand' ? 0.75 : 1.9, kind === 'sand' ? -5.45 : -4.16);
    if (world) {
      const [sx, sy] = toScreen(-4, 6);
      const s = scale();
      world.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
      world.style.width = `${(8 * s).toFixed(1)}px`;
      world.style.height = `${(20 * s).toFixed(1)}px`;
    }
    if (!film) requestAnimationFrame(frame);
  }

  if (!film) {
    requestAnimationFrame(frame);
    return;
  }
  // CSS transitions and animations follow the virtual clock too.
  const started = new WeakMap<Animation, number>();
  const sync = (): void => {
    for (const a of document.getAnimations()) {
      let s = started.get(a);
      if (s === undefined) {
        s = filmT;
        started.set(a, s);
        a.pause();
      }
      a.currentTime = (filmT - s) * 1000;
    }
  };
  (window as { __gtFilm?: unknown }).__gtFilm = {
    /** Advances the clock, applies the inputs given in screen pixels, draws one frame. */
    step(
      dt: number,
      input: { lamp?: [number, number]; poke?: [number, number]; go?: number } = {},
    ) {
      filmT += dt;
      if (input.lamp) {
        lampTarget = toWorld(input.lamp[0], input.lamp[1]);
        lampActiveAt = filmT;
      }
      if (input.go !== undefined) go(index + input.go);
      if (input.poke) {
        const [x, y] = toWorld(input.poke[0], input.poke[1]);
        poke(x, y);
      }
      sync();
      frame();
      sync();
    },
  };
  frame();
}
