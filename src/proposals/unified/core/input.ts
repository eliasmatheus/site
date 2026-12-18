/**
 * The scroll, without a scrolling page: wheel, touch and keys move one number (`s`, 0 to 1) and
 * the flight follows it with a little lag, so a flick of the wheel becomes a glide. Near a stop,
 * once the visitor lets go, it settles on the stop. Keys and the chapter list fly to a stop.
 */
import { captions } from './copy';
import { knotAt, knotIndex, stopNear, STOPS } from './journey';
import { MAX_STOPS_PER_SEC, SETTLE, TOUCH_SPAN, WHEEL_SPAN } from '../flight/pace';

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const easeInOut = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

interface CaptionWindow {
  from: number;
  to: number;
  span: number;
}

/**
 * Exact scroll intervals where each flight caption is visible on screen (same rule as core/app.ts).
 * Computed once so the single MAX_STOPS_PER_SEC knob gives every flight caption at least ~1.5 s
 * under a strong scroll without turning beats into stops or settling on them.
 */
const CAPTION_WINDOWS: readonly CaptionWindow[] = (() => {
  const centers = captions.map((c) => knotIndex(c.knot) + c.offset);
  const mins = captions.map(() => 1);
  const maxs = captions.map(() => 0);
  const steps = 2400;
  for (let i = 0; i <= steps; i++) {
    const s = i / steps;
    if (stopNear(s).presence >= 0.5) continue;
    const k = knotAt(s);
    let best = Infinity;
    let pick = -1;
    for (let j = 0; j < captions.length; j++) {
      const c = captions[j];
      const ctr = centers[j];
      if (!c || ctr === undefined) continue;
      const d = Math.abs(k - ctr);
      if (d < c.span / 2 && d < best) {
        best = d;
        pick = j;
      }
    }
    if (pick >= 0) {
      if (s < (mins[pick] ?? 1)) mins[pick] = s;
      if (s > (maxs[pick] ?? 0)) maxs[pick] = s;
    }
  }
  const out: CaptionWindow[] = [];
  for (let j = 0; j < captions.length; j++) {
    const from = mins[j] ?? 1;
    const to = maxs[j] ?? 0;
    if (to > from + 1e-4) out.push({ from, to, span: to - from });
  }
  // Closing helmet-removal gesture (home - k <= 0.425, where the shell lifts off and lowers):
  // pace the reveal under the same MAX_STOPS_PER_SEC cap so a strong scroll never blurs past it.
  const kHome = knotIndex('home');
  let closeFrom = 1;
  for (let i = 0; i <= steps; i++) {
    const s = i / steps;
    if (kHome - knotAt(s) <= 0.425) {
      closeFrom = s;
      break;
    }
  }
  if (closeFrom < 0.999) out.push({ from: closeFrom, to: 1, span: 1 - closeFrom });
  return out;
})();

/** Smallest active caption span at `x` (with a tiny entry cushion so fast flight brakes in time). */
function captionSpanAt(x: number, dir: 1 | -1): number | null {
  const leadPad = 0.005;
  let best: number | null = null;
  for (const w of CAPTION_WINDOWS) {
    const lo = dir > 0 ? w.from - leadPad : w.from - 0.001;
    const hi = dir < 0 ? w.to + leadPad : w.to + 0.001;
    if (x >= lo && x <= hi) {
      if (best === null || w.span < best) best = w.span;
    }
  }
  return best;
}

/** Distance in `s` between the neighbouring stops flanking `x` in direction `dir`. */
function legSpanAt(x: number, dir: 1 | -1): number {
  const n = STOPS.length;
  if (n < 2) return 0.14;
  let span: number;
  if (dir > 0) {
    let i = STOPS.findIndex((st) => st.s > x + 1e-4);
    if (i <= 0) i = i < 0 ? n - 1 : 1;
    const prev = STOPS[i - 1]?.s ?? 0;
    const next = STOPS[i]?.s ?? 1;
    span = next - prev;
  } else {
    let i = -1;
    for (let j = 0; j < n; j++) {
      if ((STOPS[j]?.s ?? 0) < x - 1e-4) i = j;
    }
    if (i < 0) i = 0;
    const prev = STOPS[i]?.s ?? 0;
    const next = STOPS[Math.min(n - 1, i + 1)]?.s ?? 1;
    span = next - prev;
  }
  return Math.min(0.25, Math.max(0.04, span));
}

function localMaxSpeed(x: number, dir: 1 | -1): number {
  const stopCap = MAX_STOPS_PER_SEC * legSpanAt(x, dir);
  const capSpan = captionSpanAt(x, dir);
  if (capSpan === null) return stopCap;
  return Math.min(stopCap, MAX_STOPS_PER_SEC * capSpan);
}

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

export function createScroll(opts: { reduced: boolean }): Scroll {
  let target = 0;
  let s = 0;
  let speed = 0;
  let lastInput = -1e9;
  let now = 0;
  /** Direction of the latest manual scroll gesture, so settle never pulls a weak gesture back. */
  let lastDir: -1 | 0 | 1 = 0;
  /** Momentum after a touch is released (per second). */
  let coast = 0;
  let pilot: { from: number; to: number; t: number; d: number } | null = null;
  const reduced = opts.reduced;

  const nudge = (ds: number): void => {
    pilot = null;
    lastInput = now;
    if (reduced || Math.abs(ds) < 1e-7) return;
    lastDir = ds > 0 ? 1 : -1;
    target = clamp01(target + ds);
  };

  /** Rate-normalizes manual input and softly saturates fast bursts at the local stop ceiling. */
  const compressStep = (rawDs: number, dtEv: number): number => {
    if (Math.abs(rawDs) < 1e-7) return 0;
    const dir: 1 | -1 = rawDs > 0 ? 1 : -1;
    const vMax = localMaxSpeed(target, dir);
    const vReq = rawDs / dtEv;
    return vMax * Math.tanh(vReq / vMax) * dtEv;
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
      lastDir = 0;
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
        coast *= Math.exp(-dt * 1.6);
        // A spent flick hands over to the settle, so it ends on a stop.
        if (target === 0 || target === 1 || Math.abs(coast) < 0.006) coast = 0;
      } else if (now - lastInput > 0.45 && !reduced) {
        // Let go near a stop: glide onto it in the direction of travel, never pulling backward.
        const settleRadius = Math.min(SETTLE, legSpanAt(target, lastDir || 1) * 0.22);
        let best: number | null = null;
        let bestDist = Infinity;
        for (const st of STOPS) {
          const delta = st.s - target;
          const dist = Math.abs(delta);
          if (dist < settleRadius && dist < bestDist) {
            if (lastDir === 0 || delta * lastDir >= -1e-4) {
              best = st.s;
              bestDist = dist;
            }
          }
        }
        if (best !== null) target += (best - target) * (1 - Math.exp(-dt * 2.4));
      }
      if (!pilot && !reduced) {
        const leadDir: 1 | -1 = target >= s ? 1 : -1;
        const inBeat = captionSpanAt(s, leadDir) !== null;
        const leadMax = (inBeat ? 0.34 : 0.6) * localMaxSpeed(s, leadDir);
        const lead = target - s;
        if (Math.abs(lead) > leadMax) target = clamp01(s + Math.sign(lead) * leadMax);
      }
      const prev = s;
      if (reduced) s = target;
      else s += (target - s) * (1 - Math.exp(-dt * 3.4));
      if (Math.abs(target - s) < 1e-5) s = target;
      speed = dt > 0 ? (s - prev) / dt : 0;
    },
  };

  // Wheel: pixels, lines or pages, all to pixels, compressed by the local stop-speed ceiling.
  let lastWheelT = 0;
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
      const tPerf = performance.now() / 1000;
      const dtEv = lastWheelT > 0 ? Math.min(0.08, Math.max(0.006, tPerf - lastWheelT)) : 0.08;
      lastWheelT = tPerf;
      nudge(compressStep(dy / WHEEL_SPAN, dtEv));
    },
    { passive: false },
  );

  // Touch: the finger drags the flight; a flick keeps it going.
  let lastY = 0;
  let lastT = 0;
  let vel = 0;
  let startY = 0;
  let touching = false;
  addEventListener(
    'touchstart',
    (e) => {
      // A swipe that starts on a button still flies; a tap on it still presses it.
      if (!api.enabled) return;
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
      const rawDs = dy / (innerHeight * TOUCH_SPAN);
      const dtm = Math.min(0.08, Math.max(0.006, (t - lastT) / 1000));
      vel = vel * 0.6 + (rawDs / dtm) * 0.4;
      lastY = y;
      lastT = t;
      if (!reduced) nudge(compressStep(rawDs, dtm));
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
    // A flick, unless the finger rested before lifting, capped by the same stop-speed ceiling.
    if (performance.now() - lastT < 80) {
      const dir: 1 | -1 = vel >= 0 ? 1 : -1;
      const cap = localMaxSpeed(target, dir);
      coast = Math.max(-cap, Math.min(cap, vel * 0.65));
    }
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
