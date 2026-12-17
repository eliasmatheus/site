/**
 * Pacing: the journey is told one beat at a time. Native scroll with momentum (a trackpad
 * flick, a swipe on a phone) would carry the visitor past several beats at once, at a pace that
 * changes with the length of each scene. So inside the journey's run of stops (one per beat,
 * src/engine/timeline.ts) one gesture moves exactly one stop: the wheel, a swipe or a key starts
 * a glide to the next stop and the rest of that gesture (its momentum) is absorbed. A button
 * ("Begin the journey") is one more such gesture, and a swipe is the same as a button: where the
 * story plays by itself (an autopilot) the finger sets it off and does not drag it. Every step
 * takes the same time, wherever it is. A gesture during a glide queues the next stop, up to
 * MAX_AHEAD stops ahead, so a fast visitor goes faster but never past a beat unseen.
 *
 * Nothing locks: every gesture moves the story, and past the last stop (or above the first,
 * on the landing) the scroll is native. The scroll bar and programmatic scrolls (anchors,
 * tests) do not go through the stops.
 *
 * The pure helpers at the top are tested; `createPacer` wires them to the window.
 */

/** The journey's stops: absolute scroll positions (px), ascending. */
export type Stops = readonly number[];

/** Positions closer than this (px) count as the same stop. */
const EPS = 2;
/** How long one step, stop to stop, takes to play (ms). */
export const BEAT_MS = 1000;
/** A glide never takes less than this, even for a short hop back to a stop (ms). */
const MIN_GLIDE_MS = 300;
/** How many stops a glide can run ahead of the picture when gestures pile up. */
export const MAX_AHEAD = 2;
/**
 * A pilot that holds a gesture (`AutopilotSpan.queue`) plays the rest of its run in at most
 * this long (ms): a fast visitor goes faster through it, and the next gesture finds the held
 * one already taken instead of a second one waiting behind it.
 */
export const HURRY_MS = 600;
/**
 * The longest frame a glide counts (ms). A slow frame (a renderer being built, a slow phone)
 * slows the glide down instead of jumping it ahead, so every beat still gets drawn.
 */
const MAX_FRAME_MS = 100;
/**
 * A native swipe's momentum is over once the page has stood still for this long (ms) and for
 * a few frames in a row: on a slow device a single frame can take longer than this.
 */
const MOMENTUM_IDLE_MS = 300;
/** A swipe moves the story once the finger has pulled this far (px), or less if it flicks. */
const SWIPE_ON = 40;
const FLICK_ON = 12;

/**
 * Where a scroll of `delta` px from `y` should land, or undefined to let the browser scroll.
 * Inside the stops it is the next stop in the direction of the scroll. From outside, a scroll
 * that would jump into or across them lands on the first (or last) stop instead.
 */
export function stopFor(stops: Stops, y: number, delta: number): number | undefined {
  const first = stops[0];
  const last = stops[stops.length - 1];
  if (delta === 0 || first === undefined || last === undefined) return undefined;
  if (y >= first - EPS && y <= last + EPS) {
    return delta > 0 ? stops.find((s) => s > y + EPS) : stops.findLast((s) => s < y - EPS);
  }
  if (delta > 0 && y < first && y + delta >= first) return first;
  if (delta < 0 && y > last && y + delta <= last) return last;
  return undefined;
}

/** The first stop a native scroll from `from` to `to` passed over (for touch momentum). */
export function crossedStop(stops: Stops, from: number, to: number): number | undefined {
  if (to === from) return undefined;
  return to > from
    ? stops.find((s) => s > from + EPS && s <= to)
    : stops.findLast((s) => s < from - EPS && s >= to);
}

/** Gap (px) between the first two stops, and between the last two: units outside the run. */
const edges = (stops: Stops): [number, number] => {
  const n = stops.length;
  const head = n > 1 ? (stops[1] ?? 0) - (stops[0] ?? 0) : 1;
  const tail = n > 1 ? (stops[n - 1] ?? 0) - (stops[n - 2] ?? 0) : 1;
  return [head || 1, tail || 1];
};

/**
 * Position of `y` in stop units: 2.5 is halfway from the third stop to the fourth. Outside the
 * run it goes on at the pace of the nearest step, so a glide in from the landing has a length
 * (-0.6 is six tenths of a step above the first stop).
 */
export function stopIndex(stops: Stops, y: number): number {
  const n = stops.length;
  if (n === 0) return 0;
  const first = stops[0] ?? 0;
  const last = stops[n - 1] ?? 0;
  const [head, tail] = edges(stops);
  if (y <= first) return (y - first) / head;
  if (y >= last) return n - 1 + (y - last) / tail;
  const k = stops.findLastIndex((s) => s <= y);
  const a = stops[k] ?? 0;
  const b = stops[k + 1] ?? a;
  return k + (b > a ? (y - a) / (b - a) : 0);
}

/** Scroll position (px) of a position in stop units. */
export function stopY(stops: Stops, s: number): number {
  const n = stops.length;
  if (n === 0) return 0;
  const [head, tail] = edges(stops);
  if (s <= 0) return (stops[0] ?? 0) + s * head;
  if (s >= n - 1) return (stops[n - 1] ?? 0) + (s - (n - 1)) * tail;
  const c = s;
  const k = Math.min(n - 2, Math.floor(c));
  if (k < 0) return stops[0] ?? 0;
  const a = stops[k] ?? 0;
  const b = stops[k + 1] ?? a;
  return a + (b - a) * (c - k);
}

/**
 * A point of no return (src/engine/timeline.ts, `autopilot`), in scroll px: a step down from
 * `from` plays by itself to `to` in `ms`, then the scroll is the visitor's again.
 */
export interface AutopilotSpan {
  from: number;
  to: number;
  ms: number;
  /** Rewound at its own pace, not in one beat (timeline.ts, `Autopilot.back`). */
  back?: boolean;
  /**
   * A pilot of one gesture (timeline.ts, `Autopilot.queue`). While it plays, or while the way
   * back through it plays, a gesture in either direction is held, one at most, and taken when
   * the glide ends; a later one the other way cancels it. Every gesture counts the same going
   * down and going up, so as many swipes back as forward land where the visitor set off.
   */
  queue?: boolean;
}

/**
 * The autopilot a step down from `y` sets off: `y` is on its point of no return, or past it
 * and short of its end (rewound part of the way, say).
 */
export function autopilotFrom(
  spans: readonly AutopilotSpan[],
  y: number,
): AutopilotSpan | undefined {
  return spans.find((a) => y >= a.from - EPS && y < a.to - EPS);
}

/**
 * How long the autopilot plays from `at` (stop units) to its end: its own pace inside the span,
 * one beat a step for whatever is left before the point (a glide still on its way there).
 */
export function autopilotMs(stops: Stops, span: AutopilotSpan, at: number): number {
  const from = stopIndex(stops, span.from);
  const to = stopIndex(stops, span.to);
  const before = Math.max(0, from - at);
  const inside = Math.min(1, (to - Math.max(at, from)) / (to - from || 1));
  return Math.max(MIN_GLIDE_MS, Math.round(before * BEAT_MS + inside * span.ms));
}

/** Glide length (ms) for a distance in stops: the same time for every step. */
export function glideMs(steps: number): number {
  return Math.max(MIN_GLIDE_MS, Math.round(Math.abs(steps) * BEAT_MS));
}

/**
 * A glide from `from` (moving at `speed`, stops per ms) to `to`, at rest there after `ms`:
 * position and speed at time t. A cubic Hermite curve: from rest it is a smoothstep, and a glide
 * extended mid-way keeps its speed instead of starting over. The start speed is capped so the
 * curve never overshoots the stop.
 */
export function glideAt(
  from: number,
  speed: number,
  to: number,
  ms: number,
  t: number,
): { at: number; speed: number } {
  const d = to - from;
  const u = Math.min(1, Math.max(0, t / ms));
  // Moving away from the stop, or faster than the curve can absorb: start from rest.
  const m =
    d === 0 || speed * d < 0 ? 0 : Math.min(Math.abs(speed * ms), 3 * Math.abs(d)) * Math.sign(d);
  const u2 = u * u;
  const u3 = u2 * u;
  const at = from + d * (3 * u2 - 2 * u3) + m * (u3 - 2 * u2 + u);
  const v = (d * (6 * u - 6 * u2) + m * (3 * u2 - 4 * u + 1)) / ms;
  return { at, speed: u >= 1 ? 0 : v };
}

/**
 * Splits a stream of wheel events into gestures. A trackpad flick ramps up as the fingers
 * speed up, then goes on sending events (momentum) for a second or more, with shrinking
 * deltas. A mouse wheel sends a run of even deltas while it turns. A new gesture starts after
 * a pause, when the direction flips, or when, once the gesture has peaked and is fading, the
 * deltas jump well above the tail (a new flick over the old one's momentum). The ramp of a flick
 * never counts as a new one, and a wheel kept turning stays one gesture until it rests.
 */
export function createWheelGestures(gapMs = 180): (delta: number, time: number) => boolean {
  let last = -Infinity;
  let sign = 0;
  let recent: number[] = [];
  let peak = 0;
  let fading = false;
  return (delta, time) => {
    const size = Math.abs(delta);
    const s = Math.sign(delta);
    const avg = recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : 0;
    const push = fading && recent.length >= 3 && size > 12 && size > avg * 2.2;
    const fresh = time - last > gapMs || s !== sign || push;
    last = time;
    sign = s;
    if (fresh) {
      recent = [size];
      peak = size;
      fading = false;
    } else {
      recent = [...recent.slice(-3), size];
      peak = Math.max(peak, size);
      if (size < peak * 0.6) fading = true;
    }
    return fresh;
  };
}

export interface Pacer {
  /**
   * One gesture down, as a button would give it ("Begin the journey"): the same glide, the same
   * stop and the same queue as a turn of the wheel. Above the journey it goes to the first stop.
   */
  next(): void;
  destroy(): void;
}

/** One gesture as the pacer took it: where the story was headed before it and after. */
export interface Gesture {
  /** Stop units (src/engine/pacing.ts `stopIndex`): 3 is the fourth stop. */
  from: number;
  to: number;
  /** An autopilot was set off or rewound: it can span more than one stop. */
  auto: boolean;
}

/**
 * What the pacer tells whoever watches it (the engine puts it on the stage for tests). Optional, and cheap: nothing runs per frame.
 */
export interface PacerWatch {
  /** A glide started (true) or ended (false). */
  glide?(on: boolean): void;
  /** Each gesture, once it has been taken. Only for tests. */
  gesture?: ((g: Gesture) => void) | undefined;
}

const KEYS_DOWN = new Set(['ArrowDown', 'PageDown', ' ']);
const KEYS_UP = new Set(['ArrowUp', 'PageUp']);

/**
 * Steps the window's scroll through the stops. `stops` is read on every gesture, so it can
 * follow resizes and mode changes. With `reduced`, a step is a cut, not a glide.
 */
export function createPacer(
  stops: () => Stops,
  reduced: () => boolean,
  autopilots: () => readonly AutopilotSpan[] = () => [],
  watch: PacerWatch = {},
): Pacer {
  const html = document.documentElement;
  const isNewGesture = createWheelGestures();
  let raf = 0;
  /**
   * The glide under way, in stop units, or undefined. `t` is the time it has played (ms),
   * counted frame by frame, `last` the time of the frame that drew it.
   */
  let glide:
    | {
        from: number;
        speed: number;
        to: number;
        ms: number;
        t: number;
        last: number;
        /** Past a point of no return: the story plays by itself (src/engine/timeline.ts). */
        auto?: AutopilotSpan | undefined;
        /** Through a pilot that holds gestures (`AutopilotSpan.queue`), either way. */
        pilot: boolean;
      }
    | undefined;
  /** The gesture held during a pilot: +1 down, -1 up, 0 none. */
  let queued = 0;
  /** Where the glide ends (px). */
  let aim: number | undefined;
  /** The last scroll position the glide wrote: anything else means the visitor took over. */
  let wrote = -1;
  /** The current wheel gesture already moved a stop: swallow the rest of it. */
  let holding = false;
  let touch:
    | {
        x0: number;
        y0: number;
        s0: number;
        t0: number;
        /**
         * wait: too short to tell yet. page: the page follows the finger to the next stop.
         * auto: a swipe down onto an autopilot, the page holds until the finger sets it off.
         * native: the browser scrolls. queue: a glide plays under the finger, the swipe queues
         * the next stop on release. done: this swipe already moved its stop.
         */
        mode: 'wait' | 'page' | 'auto' | 'native' | 'queue' | 'done';
        dy: number;
        /** How far the finger pulled the page towards `to` (px, signed like the scroll). */
        pull: number;
        /** The finger's speed at its last move, scroll px per ms. */
        v: number;
        /** Time of the last move. */
        tm: number;
        to?: number | undefined;
        /**
         * This swipe set an autopilot off: how far down the finger has pulled since. Pulled
         * back up by SWIPE_ON before letting go, it changes its mind and the run rewinds.
         */
        peak?: number | undefined;
      }
    | undefined;
  /**
   * A second finger landed while an autopilot plays: the fingers' moves stay the pacer's until
   * the last one is up, or a native scroll under them would drop the run between stops.
   */
  let held = false;
  /**
   * After a native swipe, its momentum is watched for as long as the page keeps moving: it
   * ends once the scroll has been still for MOMENTUM_IDLE_MS, however long it coasted.
   */
  let momentum = false;
  let momentumWatch = 0;
  /** Where the native swipe whose momentum is watched started (px). */
  let momentumFrom = 0;
  let lastY = window.scrollY;

  /** Whether the watcher was last told a glide is under way. */
  let told = false;
  const tell = (): void => {
    if ((glide !== undefined) === told) return;
    told = !told;
    watch.glide?.(told);
  };

  const here = (): number => aim ?? window.scrollY;
  /** The gesture being taken set an autopilot off (a cut, with reduced motion) or rewound it. */
  let tookAuto = false;

  /**
   * Runs a gesture's effect and, with a watcher that wants them, reports where it took the
   * story. `from` is where the gesture started (px), when the page already moved under it.
   */
  const gesture = (take: () => void, from?: number): void => {
    if (!watch.gesture) {
      take();
      return;
    }
    const st = stops();
    const before = stopIndex(st, from ?? here());
    tookAuto = glide?.auto !== undefined;
    take();
    const r = (v: number): number => Math.round(v * 100) / 100;
    watch.gesture({
      from: r(before),
      to: r(stopIndex(st, here())),
      auto: tookAuto || glide?.auto !== undefined,
    });
  };

  const jump = (top: number): void => {
    wrote = Math.round(top);
    window.scrollTo({ top, behavior: 'instant' });
  };

  const stop = (): void => {
    cancelAnimationFrame(raf);
    raf = 0;
    queued = 0;
    glide = undefined;
    aim = undefined;
    tell();
  };

  /** Position and speed of the glide on screen, in stop units. */
  const glideNow = (st: Stops): { at: number; speed: number } =>
    glide
      ? glideAt(glide.from, glide.speed, glide.to, glide.ms, glide.t)
      : { at: stopIndex(st, window.scrollY), speed: 0 };

  const tick = (now: number): void => {
    raf = 0;
    if (!glide) return;
    // The scroll bar, a link or a key the pacer does not handle moved the page: let it.
    if (Math.abs(window.scrollY - wrote) > EPS) {
      stop();
      return;
    }
    const st = stops();
    glide.t += Math.min(MAX_FRAME_MS, Math.max(0, now - glide.last));
    glide.last = now;
    const { at } = glideNow(st);
    const done = glide.t >= glide.ms;
    jump(done ? stopY(st, glide.to) : stopY(st, at));
    if (done) {
      glide = undefined;
      aim = undefined;
      const q = queued;
      queued = 0;
      // The gesture held during a pilot is taken now, from the stop the pilot reached.
      const next = q ? stopFor(st, window.scrollY, q) : undefined;
      if (next !== undefined) step(next);
      tell();
    } else raf = requestAnimationFrame(tick);
  };

  /**
   * Glide to `to`. A glide under way keeps its speed; a finger just let go lends its own. With
   * `auto`, it is an autopilot's run to its end, at the autopilot's pace (a cut when reduced).
   * `start` is where the page is when the caller just moved it (px): iOS may not report a
   * scroll written during momentum yet, and the glide must not take that for the visitor's.
   */
  /** How long going back from `at` to `target` (stop units) takes inside such spans (ms). */
  const backPace = (st: Stops, at: number, target: number): number => {
    let ms = 0;
    for (const a of autopilots()) {
      if (!a.back) continue;
      const from = stopIndex(st, a.from);
      const to = stopIndex(st, a.to);
      const lo = Math.max(from, target);
      const hi = Math.min(to, at);
      if (hi > lo) ms += ((hi - lo) / (to - from || 1)) * a.ms;
    }
    return Math.round(ms);
  };

  /** The glide plays what is left of it in HURRY_MS at most, from where it is, at its speed. */
  const hurry = (st: Stops): void => {
    if (!glide || glide.ms - glide.t <= HURRY_MS) return;
    const { at, speed } = glideNow(st);
    glide = { ...glide, from: at, speed, ms: HURRY_MS, t: 0 };
  };

  /** A glide from `at` to `target` (stop units) runs through a pilot that holds gestures. */
  const holds = (st: Stops, at: number, target: number, auto?: AutopilotSpan): boolean => {
    if (auto) return auto.queue === true;
    const lo = Math.min(at, target);
    const hi = Math.max(at, target);
    return autopilots().some(
      (a) =>
        a.queue === true &&
        Math.max(lo, stopIndex(st, a.from)) < Math.min(hi, stopIndex(st, a.to)) - 0.01,
    );
  };

  const glideTo = (to: number, fling = 0, auto?: AutopilotSpan, start?: number): void => {
    if (auto) tookAuto = true;
    const st = stops();
    if (reduced()) {
      stop();
      jump(to);
      return;
    }
    const y = start ?? window.scrollY;
    const now = glide ? glideNow(st) : { at: stopIndex(st, y), speed: 0 };
    const at = now.at;
    const speed = glide ? now.speed : fling * (stopIndex(st, y + 1) - stopIndex(st, y));
    const target = stopIndex(st, to);
    if (Math.abs(target - at) * BEAT_MS < 1 && !glide) {
      jump(to);
      return;
    }
    const last = glide?.last ?? performance.now();
    // Back up through a span that rewinds at its own pace: the share of it left to undo.
    const pace = !auto && target < at ? backPace(st, at, target) : 0;
    const ms = auto ? autopilotMs(st, auto, at) : Math.max(glideMs(target - at), pace);
    glide = {
      from: at,
      speed,
      to: target,
      ms,
      t: 0,
      last,
      auto,
      pilot: holds(st, at, target, auto),
    };
    aim = to;
    tell();
    if (!raf) {
      wrote = Math.round(y);
      raf = requestAnimationFrame(tick);
    }
  };

  /**
   * One more stop in the direction of `to`, unless the glide already runs far enough ahead.
   * Past a point of no return the story plays by itself: a step down sets the autopilot off,
   * more steps down wait for it, and a step up rewinds to the point.
   */
  const step = (to: number, now = false): void => gesture(() => take(to, now));
  /** `now`: the same swipe changed its mind, it is not a new gesture to hold. */
  const take = (to: number, now = false): void => {
    const st = stops();
    const down = to > here();
    if (glide?.pilot && !now) {
      // One gesture held at most; one the other way cancels it.
      const dir = down ? 1 : -1;
      queued = queued === 0 ? dir : queued === dir ? queued : 0;
      if (queued !== 0) hurry(st);
      return;
    }
    if (glide?.auto) {
      if (down) return;
      // Up: rewind to the point once past it. A run queued on the way there (it has not
      // reached the point yet) goes back to the stop above instead, the way it came.
      const y = stopY(st, glideNow(st).at);
      const back = y >= glide.auto.from - EPS ? glide.auto.from : st.findLast((v) => v < y - EPS);
      if (back !== undefined) glideTo(back);
      return;
    }
    if (glide) {
      const at = glideNow(st).at;
      if (Math.abs(stopIndex(st, to) - at) > MAX_AHEAD + 0.5) return;
    }
    const auto = down ? autopilotFrom(autopilots(), here()) : undefined;
    glideTo(auto ? auto.to : to, 0, auto);
  };

  const onWheel = (e: WheelEvent): void => {
    if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1;
    const delta = e.deltaY * unit;
    // One gesture, one stop, however long it lasts: with reduced motion (no glide at all), a
    // trackpad's momentum or a wheel kept turning would otherwise cut through beat after beat.
    const fresh = isNewGesture(delta, e.timeStamp);
    if (!fresh && holding) {
      e.preventDefault();
      return;
    }
    const to = stopFor(stops(), here(), delta);
    // Gliding to the first or last stop already: the extra push waits, it does not scroll on.
    if (to === undefined && !glide) {
      holding = false;
      return;
    }
    e.preventDefault();
    holding = true;
    if (to !== undefined) step(to);
  };

  const onKey = (e: KeyboardEvent): void => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target as HTMLElement | null;
    if (t?.closest('input, textarea, select, button, [contenteditable]')) return;
    // Home and End are the browser's: a glide under way (a 5 s autopilot, say) lets go, or
    // WebKit's smooth scroll to the end would be overwritten frame after frame.
    if (e.key === 'Home' || e.key === 'End') {
      stop();
      return;
    }
    const down = KEYS_DOWN.has(e.key) && !(e.key === ' ' && e.shiftKey);
    const up = KEYS_UP.has(e.key) || (e.key === ' ' && e.shiftKey);
    if (!down && !up) return;
    const big = e.key === 'ArrowDown' || e.key === 'ArrowUp' ? 40 : window.innerHeight * 0.85;
    const to = stopFor(stops(), here(), down ? big : -big);
    if (to === undefined && !glide) return;
    e.preventDefault();
    if (to !== undefined) step(to);
  };

  const onTouchStart = (e: TouchEvent): void => {
    const t = e.touches[0];
    if (!t || e.touches.length > 1) {
      touch = undefined;
      held = glide?.auto !== undefined;
      return;
    }
    momentum = false;
    // A swipe during a glide queues the next stop; the glide keeps playing under the finger.
    touch = {
      x0: t.clientX,
      y0: t.clientY,
      s0: window.scrollY,
      t0: e.timeStamp,
      mode: glide ? 'queue' : 'wait',
      dy: 0,
      pull: 0,
      v: 0,
      tm: e.timeStamp,
    };
  };

  /** A swipe from `y` in direction `dir` lands on a stop: the page holds the finger. */
  const paged = (y: number, dir: number): boolean =>
    dir !== 0 && stopFor(stops(), y, dir * window.innerHeight) !== undefined;
  /** Pinch-zoomed in: the finger pans the zoomed page, the browser's job. */
  const zoomed = (): boolean => (window.visualViewport?.scale ?? 1) > 1.01;

  const onTouchMove = (e: TouchEvent): void => {
    const t = e.touches[0];
    if (!touch || !t) {
      if (held && glide?.auto && e.cancelable) e.preventDefault();
      return;
    }
    const dy = touch.y0 - t.clientY;
    const dx = t.clientX - touch.x0;
    const dt = e.timeStamp - touch.tm;
    if (dt > 0) touch.v = (dy - touch.dy) / dt;
    touch.tm = e.timeStamp;
    touch.dy = dy;
    if (touch.mode === 'queue' || touch.mode === 'done') {
      if (e.cancelable) e.preventDefault();
      if (touch.peak !== undefined) {
        touch.peak = Math.max(touch.peak, dy);
        // The finger turned back before letting go: the same as a swipe up, once per swipe.
        if (touch.peak - dy > SWIPE_ON) {
          touch.peak = undefined;
          if (glide?.auto) step(touch.s0, true);
        }
      }
      return;
    }
    if (touch.mode === 'wait') {
      // Sideways, or on a pinch-zoomed page, the finger pans: the browser's, not a beat.
      const pan = zoomed() || Math.abs(dx) > Math.abs(dy);
      if (Math.abs(dy) < 8) {
        // Towards a stop, even the first few px are the page's: on iOS, one move left to the
        // browser starts a native scroll, and after it no move can be cancelled. Away from the
        // journey (up from its first stop, back to the landing) they stay the browser's.
        if (e.cancelable && !pan && paged(touch.s0, Math.sign(dy))) e.preventDefault();
        return;
      }
      // A swipe inside the journey, or within a screen of it, is paged: it lands on the next
      // stop (or the first). One from further away (the landing) scrolls natively and its
      // momentum is caught at the first stop it crosses.
      const to = stopFor(stops(), touch.s0, Math.sign(dy) * window.innerHeight);
      touch.mode = to !== undefined && e.cancelable && !pan ? 'page' : 'native';
      touch.to = to;
      // Down onto a point of no return, the swipe is the button: the finger does not drag the
      // walk (or the tunnel) ahead, it sets it off, and the autopilot plays all of it.
      if (touch.mode === 'page' && to !== undefined && to > touch.s0) {
        if (autopilotFrom(autopilots(), touch.s0)) touch.mode = 'auto';
      }
    }
    if ((touch.mode !== 'page' && touch.mode !== 'auto') || touch.to === undefined) return;
    e.preventDefault();
    const span = touch.to - touch.s0;
    touch.pull = Math.sign(span) * Math.min(Math.abs(span), Math.max(0, dy * Math.sign(span)));
    if (touch.mode === 'auto') {
      // With reduced motion it waits for the finger to let go, then cuts.
      if (!reduced() && Math.abs(touch.pull) > SWIPE_ON) {
        touch.mode = 'done';
        touch.peak = dy;
        step(touch.to);
      }
      return;
    }
    // The page follows the finger, up to the next stop. With reduced motion it holds, and the
    // release cuts to the stop: no camera sweeps under the finger.
    if (!reduced()) jump(touch.s0 + touch.pull);
  };

  const onTouchEnd = (e: TouchEvent): void => {
    // One finger up and another still down while an autopilot plays: keep holding the page.
    held = e.touches.length > 0 && (held || touch !== undefined) && glide?.auto !== undefined;
    if (held) touch = undefined;
    if (!touch) return;
    if ((touch.mode === 'page' || touch.mode === 'auto') && touch.to !== undefined) {
      const moved = Math.abs(touch.pull);
      const fast = moved / Math.max(1, e.timeStamp - touch.t0) > 0.3;
      const on = moved > SWIPE_ON || (moved > FLICK_ON && fast);
      // On release: a flick too short to set it off during the move (or any swipe, with
      // reduced motion) sets it off now.
      if (touch.mode === 'auto') {
        if (on) step(touch.to);
      } else {
        const { to, s0, v } = touch;
        gesture(() => glideTo(on ? to : s0, on ? v : 0), s0);
      }
    } else if (touch.mode === 'queue' && Math.abs(touch.dy) > 24) {
      const to = stopFor(stops(), here(), Math.sign(touch.dy) * window.innerHeight);
      if (to !== undefined) step(to);
    } else if (touch.mode === 'native') {
      momentumFrom = touch.s0;
      watchMomentum();
    }
    lastY = window.scrollY;
    touch = undefined;
  };

  /**
   * The system took the gesture (a system swipe, an alert, the browser): nothing is pressed.
   * A page the finger dragged glides back where it was; an autopilot already set off plays on.
   */
  const onTouchCancel = (): void => {
    held = false;
    if (touch?.mode === 'page') glideTo(touch.s0);
    else if (touch?.mode === 'native') {
      momentumFrom = touch.s0;
      watchMomentum();
    }
    lastY = window.scrollY;
    touch = undefined;
  };

  /** Watch a native swipe's momentum, frame by frame, until the page stands still. */
  const watchMomentum = (): void => {
    momentum = true;
    cancelAnimationFrame(momentumWatch);
    let y = window.scrollY;
    let moved = performance.now();
    let still = 0;
    const look = (now: number): void => {
      if (!momentum) return;
      if (window.scrollY !== y) {
        y = window.scrollY;
        moved = now;
        still = 0;
      } else still++;
      if (still >= 3 && now - moved >= MOMENTUM_IDLE_MS) momentum = false;
      else momentumWatch = requestAnimationFrame(look);
    };
    momentumWatch = requestAnimationFrame(look);
  };

  /** A native swipe's momentum stops at the first stop it crosses. */
  const onScroll = (): void => {
    const y = window.scrollY;
    if (momentum && !touch && !glide) {
      const s = crossedStop(stops(), lastY, y);
      if (s !== undefined) {
        momentum = false;
        const down = y > lastY;
        gesture(() => {
          // iOS ignores a programmatic scroll during momentum unless the scroll is cut first.
          html.style.overflow = 'hidden';
          jump(s);
          requestAnimationFrame(() => {
            html.style.overflow = '';
          });
          // Coasting down past a point of no return: the autopilot plays the rest of it.
          const auto = down ? autopilotFrom(autopilots(), s) : undefined;
          if (auto && s > auto.from + EPS) glideTo(auto.to, 0, auto, s);
        }, momentumFrom);
      }
    }
    lastY = window.scrollY;
  };

  window.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKey);
  window.addEventListener('touchstart', onTouchStart, { passive: true });
  window.addEventListener('touchmove', onTouchMove, { passive: false });
  window.addEventListener('touchend', onTouchEnd, { passive: true });
  window.addEventListener('touchcancel', onTouchCancel, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });

  return {
    next() {
      const st = stops();
      const y = here();
      const first = st[0];
      const to = first !== undefined && y < first - EPS ? first : stopFor(st, y, 1);
      if (to !== undefined) step(to);
    },
    destroy() {
      stop();
      cancelAnimationFrame(momentumWatch);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchCancel);
      window.removeEventListener('scroll', onScroll);
    },
  };
}
