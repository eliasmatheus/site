/**
 * The scroll, without a scrolling page: wheel, touch and keys move one number (`s`, 0 to 1) and
 * the flight follows it with a little lag, so a flick of the wheel becomes a glide. Near a stop,
 * once the visitor lets go, it settles on the stop. Keys and the chapter list fly to a stop.
 */
import { STOPS } from './journey';

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const easeInOut = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export interface Scroll {
  /** Where the visitor asked to be. */
  readonly target: number;
  /** Where the flight is (damped). */
  readonly s: number;
  /** Speed of `s`, per second. */
  readonly speed: number;
  /** Fly to `s` over `seconds`. */
  fly(s: number, seconds?: number): void;
  /** Next or previous stop. */
  step(dir: 1 | -1): void;
  /** Advance by one frame. */
  update(dt: number): void;
  /** True for a moment after any input: the interface shows its hints only when idle. */
  readonly idle: number;
  enabled: boolean;
}

/** Wheel pixels for the whole flight. */
const WHEEL_SPAN = 9000;
/** Screen heights of finger travel for the whole flight. */
const TOUCH_SPAN = 5.5;
/** How close to a stop the flight settles on it once the visitor stops. */
const SETTLE = 0.045;

export function createScroll(opts: { reduced: boolean }): Scroll {
  let target = 0;
  let s = 0;
  let speed = 0;
  let lastInput = -1e9;
  let now = 0;
  /** Momentum after a touch is released (per second). */
  let coast = 0;
  let pilot: { from: number; to: number; t: number; d: number } | null = null;
  const reduced = opts.reduced;

  const nudge = (ds: number): void => {
    pilot = null;
    lastInput = now;
    if (reduced) return;
    target = clamp01(target + ds);
  };

  const stopIndexFrom = (x: number, dir: 1 | -1): number => {
    if (dir > 0) {
      const i = STOPS.findIndex((st) => st.s > x + 0.004);
      return i < 0 ? STOPS.length - 1 : i;
    }
    let i = -1;
    STOPS.forEach((st, j) => {
      if (st.s < x - 0.004) i = j;
    });
    return Math.max(0, i);
  };

  const api: Scroll = {
    enabled: false,
    get target() {
      return target;
    },
    get s() {
      return s;
    },
    get speed() {
      return speed;
    },
    get idle() {
      return now - lastInput;
    },
    fly(to: number, seconds = 2.4) {
      coast = 0;
      lastInput = now;
      const goal = clamp01(to);
      if (reduced) {
        target = goal;
        s = goal;
        return;
      }
      pilot = { from: target, to: goal, t: 0, d: Math.max(0.3, seconds) };
    },
    step(dir) {
      const from = pilot ? pilot.to : target;
      const i = stopIndexFrom(from, dir);
      const st = STOPS[i];
      if (!st) return;
      const dist = Math.abs(st.s - s);
      api.fly(st.s, 1.2 + dist * 6);
    },
    update(dt) {
      now += dt;
      if (!api.enabled) return;
      if (pilot) {
        pilot.t += dt;
        const k = easeInOut(Math.min(1, pilot.t / pilot.d));
        target = pilot.from + (pilot.to - pilot.from) * k;
        if (pilot.t >= pilot.d) pilot = null;
      } else if (Math.abs(coast) > 1e-4) {
        target = clamp01(target + coast * dt);
        coast *= Math.exp(-dt * 3.2);
        // A spent flick hands over to the settle, so it ends on a stop.
        if (target === 0 || target === 1 || Math.abs(coast) < 0.012) coast = 0;
      } else if (now - lastInput > 0.45 && !reduced) {
        // Let go near a stop: glide onto it.
        let best: number | null = null;
        for (const st of STOPS) {
          if (Math.abs(st.s - target) < SETTLE) best = st.s;
        }
        if (best !== null) target += (best - target) * (1 - Math.exp(-dt * 2.2));
      }
      const prev = s;
      if (reduced) s = target;
      else s += (target - s) * (1 - Math.exp(-dt * 3.2));
      if (Math.abs(target - s) < 1e-5) s = target;
      speed = dt > 0 ? (s - prev) / dt : 0;
    },
  };

  // Wheel: pixels, lines or pages, all to pixels.
  addEventListener(
    'wheel',
    (e) => {
      if (!api.enabled) return;
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1;
      const dy = e.deltaY * unit;
      if (reduced) {
        if (Math.abs(dy) > 4 && now - lastInput > 0.6) api.step(dy > 0 ? 1 : -1);
        lastInput = now;
        return;
      }
      coast = 0;
      nudge(Math.max(-220, Math.min(220, dy)) / WHEEL_SPAN);
    },
    { passive: false },
  );

  // Touch: the finger drags the flight; a flick keeps it going.
  let lastY = 0;
  let lastT = 0;
  let vel = 0;
  let startY = 0;
  let touching = false;
  const isControl = (t: EventTarget | null): boolean =>
    t instanceof Element && !!t.closest('a, button, [data-tap]');
  addEventListener(
    'touchstart',
    (e) => {
      if (!api.enabled || isControl(e.target)) return;
      const y = e.touches[0]?.clientY ?? 0;
      touching = true;
      lastY = y;
      startY = y;
      lastT = performance.now();
      vel = 0;
      coast = 0;
      pilot = null;
    },
    { passive: true },
  );
  addEventListener(
    'touchmove',
    (e) => {
      if (!touching) return;
      e.preventDefault();
      const y = e.touches[0]?.clientY ?? lastY;
      const t = performance.now();
      const dy = lastY - y;
      const ds = dy / (innerHeight * TOUCH_SPAN);
      const dtm = Math.max(1, t - lastT) / 1000;
      vel = vel * 0.6 + (ds / dtm) * 0.4;
      lastY = y;
      lastT = t;
      if (!reduced) nudge(ds);
    },
    { passive: false },
  );
  addEventListener('touchend', () => {
    if (!touching) return;
    touching = false;
    lastInput = now;
    if (reduced) {
      const d = startY - lastY;
      if (Math.abs(d) > 30) api.step(d > 0 ? 1 : -1);
      return;
    }
    // A flick, unless the finger rested before lifting.
    if (performance.now() - lastT < 80) coast = Math.max(-0.4, Math.min(0.4, vel)) * 0.6;
  });

  addEventListener('keydown', (e) => {
    if (!api.enabled) return;
    if (e.target instanceof HTMLElement && e.target.closest('input, textarea')) return;
    const k = e.key;
    if (k === 'ArrowDown' || k === 'PageDown' || (k === ' ' && !e.shiftKey)) {
      e.preventDefault();
      api.step(1);
    } else if (k === 'ArrowUp' || k === 'PageUp' || (k === ' ' && e.shiftKey)) {
      e.preventDefault();
      api.step(-1);
    } else if (k === 'Home') {
      e.preventDefault();
      api.fly(0, 4);
    } else if (k === 'End') {
      e.preventDefault();
      api.fly(1, 4);
    }
  });

  return api;
}
